import axios from 'axios';
import { WebhookEndpoint, WebhookEvent } from '../models/index.js';
import {
  decryptSecret,
  encryptSecret,
  generatePrefixedId,
  generateRandomToken,
  signWebhookPayload
} from '../utils/crypto.js';
import { env } from '../config/env.js';
import { getRedisClient } from '../config/redis.js';
import { logger } from '../config/logger.js';
import { emitSocketEvent } from './socketService.js';

export const WEBHOOK_QUEUE_KEY = 'payshield:webhook_queue';

export function computeNextRetryDate(attemptCount, baseMs = 5000) {
  const backoffMs = baseMs * Math.pow(3, Math.max(0, attemptCount - 1));
  return new Date(Date.now() + backoffMs);
}

export async function createWebhookEndpoint({ merchantId, url, description, subscribedEvents }) {
  const rawSecret = `whsec_${generateRandomToken(24)}`;
  const secretPreview = `${rawSecret.slice(0, 10)}...${rawSecret.slice(-4)}`;

  const endpoint = await WebhookEndpoint.create({
    merchantId,
    url,
    description: description || '',
    signingSecretEncrypted: encryptSecret(rawSecret),
    secretPreview,
    subscribedEvents
  });

  return { endpoint, rawSecret };
}

export async function rotateWebhookSecret({ endpointId, merchantId }) {
  const endpoint = await WebhookEndpoint.findOne({ _id: endpointId, merchantId });
  if (!endpoint) return null;

  const rawSecret = `whsec_${generateRandomToken(24)}`;
  endpoint.signingSecretEncrypted = encryptSecret(rawSecret);
  endpoint.secretPreview = `${rawSecret.slice(0, 10)}...${rawSecret.slice(-4)}`;
  await endpoint.save();

  return { endpoint, rawSecret };
}

/**
 * Enqueues webhook events AFTER a financial operation has committed.
 * Webhook failures never roll back a payment or refund.
 */
export async function dispatchWebhookEvent({ merchantId, eventType, data }) {
  try {
    const endpoints = await WebhookEndpoint.find({
      merchantId,
      isActive: true,
      subscribedEvents: eventType
    }).select('+signingSecretEncrypted');

    if (!endpoints.length) return [];

    const createdEvents = [];
    const redis = getRedisClient();

    for (const endpoint of endpoints) {
      const eventId = generatePrefixedId('EVT');
      const timestamp = Math.floor(Date.now() / 1000);
      const payload = {
        id: eventId,
        type: eventType,
        createdAt: new Date(timestamp * 1000).toISOString(),
        data
      };

      const secret = decryptSecret(endpoint.signingSecretEncrypted);
      const signature = signWebhookPayload(secret, timestamp, payload);

      const eventDoc = await WebhookEvent.create({
        eventId,
        endpointId: endpoint._id,
        merchantId,
        eventType,
        payload,
        signature,
        status: 'PENDING',
        attemptCount: 0,
        maxAttempts: env.webhookMaxAttempts,
        nextRetryAt: new Date()
      });

      createdEvents.push(eventDoc);

      if (redis) {
        await redis.lpush(WEBHOOK_QUEUE_KEY, String(eventDoc._id)).catch(() => {});
      }

      if (env.webhookWorkerEnabled) {
        // Trigger immediate async delivery attempt without blocking the HTTP response
        setImmediate(() => {
          attemptWebhookDelivery(eventDoc._id).catch((err) => {
            logger.warn('Async webhook delivery error', { eventId, error: err.message });
          });
        });
      }
    }

    return createdEvents;
  } catch (err) {
    logger.warn('Failed to enqueue webhook events', { eventType, error: err.message });
    return [];
  }
}

export async function attemptWebhookDelivery(
  eventIdOrMongoId,
  { httpClient = axios, retryBaseMs = 5000 } = {}
) {
  const query = /^[0-9a-fA-F]{24}$/.test(String(eventIdOrMongoId))
    ? { _id: eventIdOrMongoId }
    : { eventId: eventIdOrMongoId };

  const event = await WebhookEvent.findOne(query);
  if (!event || event.status === 'DELIVERED') return event;

  const endpoint = await WebhookEndpoint.findById(event.endpointId).select(
    '+signingSecretEncrypted'
  );
  if (!endpoint || !endpoint.isActive) {
    event.status = 'FAILED';
    event.lastError = 'Endpoint missing or inactive';
    await event.save();
    return event;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const secret = decryptSecret(endpoint.signingSecretEncrypted);
  const signature = signWebhookPayload(secret, timestamp, event.payload);
  event.signature = signature;
  event.attemptCount += 1;

  const startMs = Date.now();
  try {
    const response = await httpClient.post(endpoint.url, event.payload, {
      timeout: env.webhookTimeoutMs,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'PayShield-Webhooks/1.0',
        'X-PayShield-Event': event.eventType,
        'X-PayShield-Delivery': event.eventId,
        'X-PayShield-Timestamp': String(timestamp),
        'X-PayShield-Signature': signature
      },
      validateStatus: () => true
    });

    const durationMs = Date.now() - startMs;
    const responseText =
      typeof response.data === 'string'
        ? response.data.slice(0, 500)
        : JSON.stringify(response.data || {}).slice(0, 500);

    event.lastStatusCode = response.status;
    event.deliveryAttempts.push({
      attemptNumber: event.attemptCount,
      attemptedAt: new Date(),
      statusCode: response.status,
      responseBody: responseText,
      error: response.status >= 200 && response.status < 300 ? '' : `HTTP ${response.status}`,
      durationMs
    });

    if (response.status >= 200 && response.status < 300) {
      event.status = 'DELIVERED';
      event.deliveredAt = new Date();
      event.lastError = null;
    } else if (event.attemptCount >= event.maxAttempts) {
      event.status = 'FAILED';
      event.lastError = `HTTP ${response.status} after ${event.attemptCount} attempts`;
    } else {
      event.status = 'RETRYING';
      event.lastError = `HTTP ${response.status}`;
      event.nextRetryAt = computeNextRetryDate(event.attemptCount, retryBaseMs);
    }
  } catch (err) {
    const durationMs = Date.now() - startMs;
    event.lastStatusCode = null;
    event.lastError = err.message;
    event.deliveryAttempts.push({
      attemptNumber: event.attemptCount,
      attemptedAt: new Date(),
      statusCode: null,
      responseBody: '',
      error: err.message,
      durationMs
    });

    if (event.attemptCount >= event.maxAttempts) {
      event.status = 'FAILED';
    } else {
      event.status = 'RETRYING';
      event.nextRetryAt = computeNextRetryDate(event.attemptCount, retryBaseMs);
    }
  }

  await event.save();

  emitSocketEvent({
    merchantId: String(event.merchantId),
    event: 'webhook:delivery',
    payload: {
      eventId: event.eventId,
      eventType: event.eventType,
      status: event.status,
      attemptCount: event.attemptCount,
      lastStatusCode: event.lastStatusCode
    }
  });

  return event;
}
