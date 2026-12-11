import { FraudAlert, FraudRule } from '../models/index.js';
import {
  ensureDefaultFraudRules,
  reviewFraudAlert
} from '../services/fraudService.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from '../services/auditService.js';

export async function listFraudAlerts(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.actor.role === 'merchant' && req.merchant) {
      filter.merchantId = req.merchant._id;
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.riskLevel) filter.riskLevel = req.query.riskLevel;

    const [alerts, total] = await Promise.all([
      FraudAlert.find(filter)
        .populate('transactionId', 'transactionId amount currency status paymentMethod riskScore')
        .populate('paymentOrderId', 'orderId description')
        .populate('merchantId', 'businessName merchantCode')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      FraudAlert.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { alerts },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    return next(err);
  }
}

export async function getFraudAlertDetail(req, res, next) {
  try {
    const alert = await FraudAlert.findOne({ alertId: req.params.alertId })
      .populate('transactionId')
      .populate('paymentOrderId')
      .populate('merchantId', 'businessName merchantCode')
      .populate('reviewedBy', 'name email role')
      .lean();

    if (!alert) throw new NotFoundError('Fraud alert not found');

    if (
      req.actor.role === 'merchant' &&
      String(alert.merchantId?._id || alert.merchantId) !== String(req.merchant?._id)
    ) {
      throw new ForbiddenError('Access denied to this fraud alert');
    }

    return sendSuccess(res, { data: { alert } });
  } catch (err) {
    return next(err);
  }
}

export async function reviewAlert(req, res, next) {
  try {
    const alert = await reviewFraudAlert({
      alertId: req.params.alertId,
      action: req.body.action,
      notes: req.body.notes,
      reviewer: req.user,
      reqMeta: req.reqMeta
    });
    return sendSuccess(res, {
      message: `Fraud alert marked as ${alert.status}`,
      data: { alert }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listFraudRules(_req, res, next) {
  try {
    await ensureDefaultFraudRules();
    const rules = await FraudRule.find().sort({ code: 1 }).lean();
    return sendSuccess(res, { data: { rules } });
  } catch (err) {
    return next(err);
  }
}

export async function updateFraudRule(req, res, next) {
  try {
    const rule = await FraudRule.findOne({ code: req.params.code.toUpperCase() });
    if (!rule) throw new NotFoundError('Fraud rule not found');

    if (req.body.enabled !== undefined) rule.enabled = req.body.enabled;
    if (req.body.weight !== undefined) rule.weight = req.body.weight;
    if (req.body.severity !== undefined) rule.severity = req.body.severity;
    if (req.body.thresholdConfig !== undefined) {
      rule.thresholdConfig = { ...rule.thresholdConfig, ...req.body.thresholdConfig };
    }
    rule.updatedBy = req.user._id;
    await rule.save();

    await recordAuditLog({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'FRAUD_RULE_UPDATED',
      resourceType: 'FraudRule',
      resourceId: rule.code,
      ipAddress: req.reqMeta.ipAddress,
      userAgent: req.reqMeta.userAgent,
      requestId: req.reqMeta.requestId,
      details: req.body
    });

    return sendSuccess(res, { message: 'Fraud rule updated', data: { rule } });
  } catch (err) {
    return next(err);
  }
}
