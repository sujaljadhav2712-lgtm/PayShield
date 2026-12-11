import { AuditLog } from '../models/index.js';
import { logger, sanitizeForLog } from '../config/logger.js';

export async function recordAuditLog({
  actorId = null,
  actorRole = 'system',
  actorType = 'USER',
  action,
  resourceType,
  resourceId = null,
  merchantId = null,
  ipAddress = '',
  userAgent = '',
  requestId = '',
  status = 'SUCCESS',
  details = {}
}) {
  try {
    await AuditLog.create({
      actorId,
      actorRole,
      actorType,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      merchantId,
      ipAddress,
      userAgent,
      requestId,
      status,
      details: sanitizeForLog(details)
    });
  } catch (err) {
    logger.warn('Failed to persist audit log', { action, error: err.message });
  }
}
