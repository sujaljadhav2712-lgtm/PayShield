import { WebhookEndpoint, WebhookEvent } from '../models/index.js';
import {
  attemptWebhookDelivery,
  createWebhookEndpoint,
  dispatchWebhookEvent,
  rotateWebhookSecret
} from '../services/webhookService.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from '../services/auditService.js';

export async function listEndpoints(req, res, next) {
  try {
    const filter = req.actor.role === 'admin' ? {} : { merchantId: req.merchant._id };
    const endpoints = await WebhookEndpoint.find(filter).sort({ createdAt: -1 }).lean();
    return sendSuccess(res, { data: { endpoints } });
  } catch (err) {
    return next(err);
  }
}

export async function addEndpoint(req, res, next) {
  try {
    const { endpoint, rawSecret } = await createWebhookEndpoint({
      merchantId: req.merchant._id,
      url: req.body.url,
      description: req.body.description,
      subscribedEvents: req.body.subscribedEvents
    });

    await recordAuditLog({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'WEBHOOK_ENDPOINT_CREATED',
      resourceType: 'WebhookEndpoint',
      resourceId: endpoint._id,
      merchantId: req.merchant._id,
      ipAddress: req.reqMeta.ipAddress,
      userAgent: req.reqMeta.userAgent,
      requestId: req.reqMeta.requestId,
      details: { url: endpoint.url, subscribedEvents: endpoint.subscribedEvents }
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Webhook endpoint created. Save the signing secret; it is only displayed once.',
      data: { endpoint: endpoint.toJSON(), signingSecret: rawSecret }
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateEndpoint(req, res, next) {
  try {
    const endpoint = await WebhookEndpoint.findOne({
      _id: req.params.id,
      merchantId: req.merchant._id
    });
    if (!endpoint) throw new NotFoundError('Webhook endpoint not found');

    Object.assign(endpoint, req.body);
    await endpoint.save();

    return sendSuccess(res, {
      message: 'Webhook endpoint updated',
      data: { endpoint }
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteEndpoint(req, res, next) {
  try {
    const endpoint = await WebhookEndpoint.findOneAndDelete({
      _id: req.params.id,
      merchantId: req.merchant._id
    });
    if (!endpoint) throw new NotFoundError('Webhook endpoint not found');

    return sendSuccess(res, { message: 'Webhook endpoint deleted' });
  } catch (err) {
    return next(err);
  }
}

export async function rotateEndpointSecret(req, res, next) {
  try {
    const result = await rotateWebhookSecret({
      endpointId: req.params.id,
      merchantId: req.merchant._id
    });
    if (!result) throw new NotFoundError('Webhook endpoint not found');

    return sendSuccess(res, {
      message: 'Webhook signing secret rotated',
      data: { endpoint: result.endpoint.toJSON(), signingSecret: result.rawSecret }
    });
  } catch (err) {
    return next(err);
  }
}

export async function sendTestWebhook(req, res, next) {
  try {
    const endpoint = await WebhookEndpoint.findOne({
      _id: req.params.id,
      merchantId: req.merchant._id
    });
    if (!endpoint) throw new NotFoundError('Webhook endpoint not found');

    const events = await dispatchWebhookEvent({
      merchantId: req.merchant._id,
      eventType: endpoint.subscribedEvents[0] || 'payment.succeeded',
      data: {
        test: true,
        message: 'PayShield test webhook ping',
        timestamp: new Date().toISOString()
      }
    });

    if (events[0]) {
      await attemptWebhookDelivery(events[0]._id);
    }
    const updated = events[0] ? await WebhookEvent.findById(events[0]._id).lean() : null;

    return sendSuccess(res, {
      message: 'Test webhook dispatched',
      data: { event: updated }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listWebhookEvents(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const skip = (page - 1) * limit;

    const filter = req.actor.role === 'admin' ? {} : { merchantId: req.merchant._id };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.eventType) filter.eventType = req.query.eventType;

    const [events, total] = await Promise.all([
      WebhookEvent.find(filter)
        .populate('endpointId', 'url description')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      WebhookEvent.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { events },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    return next(err);
  }
}

export async function retryWebhookEvent(req, res, next) {
  try {
    const evt = await WebhookEvent.findOne({ eventId: req.params.eventId });
    if (!evt) throw new NotFoundError('Webhook event not found');

    if (
      req.actor.role === 'merchant' &&
      String(evt.merchantId) !== String(req.merchant?._id)
    ) {
      throw new ForbiddenError('Access denied to this webhook event');
    }

    if (evt.status === 'FAILED') {
      evt.maxAttempts += 1;
      evt.status = 'RETRYING';
      await evt.save();
    }

    const updated = await attemptWebhookDelivery(evt._id);
    return sendSuccess(res, {
      message: `Webhook delivery attempt recorded (${updated.status})`,
      data: { event: updated }
    });
  } catch (err) {
    return next(err);
  }
}
