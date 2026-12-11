import { Notification } from '../models/index.js';
import { emitSocketEvent } from './socketService.js';
import { logger } from '../config/logger.js';

export async function createNotification({
  recipientUserId = null,
  recipientRole = null,
  merchantId = null,
  type = 'SYSTEM',
  title,
  message,
  severity = 'INFO',
  metadata = {},
  socketEvent = 'notification:new',
  notifyAdmins = false
}) {
  try {
    const notification = await Notification.create({
      recipientUserId,
      recipientRole,
      merchantId,
      type,
      title,
      message,
      severity,
      metadata
    });

    emitSocketEvent({
      userId: recipientUserId ? String(recipientUserId) : null,
      merchantId: merchantId ? String(merchantId) : null,
      notifyAdmins,
      event: socketEvent,
      payload: notification.toJSON()
    });

    return notification;
  } catch (err) {
    logger.warn('Failed to create notification', { title, error: err.message });
    return null;
  }
}
