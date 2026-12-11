import { WebhookEvent } from '../models/index.js';
import { getRedisClient } from '../config/redis.js';
import { logger } from '../config/logger.js';
import { attemptWebhookDelivery, WEBHOOK_QUEUE_KEY } from '../services/webhookService.js';

let intervalHandle = null;
let processing = false;

async function drainWebhookQueue() {
  if (processing) return;
  processing = true;

  try {
    const redis = getRedisClient();
    if (redis) {
      for (let i = 0; i < 10; i += 1) {
        const eventId = await redis.rpop(WEBHOOK_QUEUE_KEY).catch(() => null);
        if (!eventId) break;
        await attemptWebhookDelivery(eventId);
      }
    }

    const dueEvents = await WebhookEvent.find({
      status: { $in: ['PENDING', 'RETRYING'] },
      nextRetryAt: { $lte: new Date() }
    })
      .sort({ nextRetryAt: 1 })
      .limit(15)
      .select('_id')
      .lean();

    for (const evt of dueEvents) {
      await attemptWebhookDelivery(evt._id);
    }
  } catch (err) {
    logger.warn('Webhook worker cycle failed', { error: err.message });
  } finally {
    processing = false;
  }
}

export function startWebhookWorker(pollIntervalMs = 5000) {
  if (intervalHandle) return;
  intervalHandle = setInterval(drainWebhookQueue, pollIntervalMs);
  logger.info('Webhook delivery worker started', { pollIntervalMs });
}

export function stopWebhookWorker() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
