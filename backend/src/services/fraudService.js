import { FraudAlert, FraudRule, Transaction } from '../models/index.js';
import { generatePrefixedId } from '../utils/crypto.js';
import { createNotification } from './notificationService.js';
import { recordAuditLog } from './auditService.js';
import { emitSocketEvent } from './socketService.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';

export const DEFAULT_FRAUD_RULES = [
  {
    code: 'VELOCITY_BURST',
    name: 'High Transaction Velocity',
    description: 'Flags multiple transactions initiated within a short time window',
    enabled: true,
    weight: 30,
    severity: 'MEDIUM',
    thresholdConfig: { maxCount: 4, windowMinutes: 5 }
  },
  {
    code: 'HIGH_AMOUNT',
    name: 'Unusually Large Payment Amount',
    description: 'Flags transactions exceeding the configured high-value amount threshold',
    enabled: true,
    weight: 35,
    severity: 'HIGH',
    thresholdConfig: { amountThreshold: 500000 } // $5,000.00 in cents
  },
  {
    code: 'REPEATED_FAILURES',
    name: 'Repeated Failed Payment Attempts',
    description: 'Flags repeated failed payment attempts in a short period',
    enabled: true,
    weight: 30,
    severity: 'HIGH',
    thresholdConfig: { failureThreshold: 3, windowMinutes: 15 }
  },
  {
    code: 'RAPID_FREQUENCY',
    name: 'Rapid Sequential Attempts',
    description: 'Flags transactions submitted within seconds of the previous transaction',
    enabled: true,
    weight: 20,
    severity: 'MEDIUM',
    thresholdConfig: { minGapSeconds: 10 }
  },
  {
    code: 'DUPLICATE_PATTERN',
    name: 'Repeated Identical Amount Pattern',
    description: 'Flags identical payment amounts to the same merchant within 2 minutes',
    enabled: true,
    weight: 25,
    severity: 'MEDIUM',
    thresholdConfig: { windowMinutes: 2, duplicateCount: 2 }
  }
];

export async function ensureDefaultFraudRules() {
  for (const rule of DEFAULT_FRAUD_RULES) {
    await FraudRule.updateOne(
      { code: rule.code },
      { $setOnInsert: rule },
      { upsert: true }
    );
  }
}

export async function evaluateTransactionRisk({
  merchant,
  customerId = null,
  amount,
  simulationOutcome = 'AUTO_SUCCESS',
  session = null
}) {
  await ensureDefaultFraudRules();
  const rulesQuery = FraudRule.find({ enabled: true }).lean();
  if (session) rulesQuery.session(session);
  const rules = await rulesQuery;

  const triggeredRules = [];
  let rawScore = 0;

  const now = Date.now();
  const scopeFilter = customerId
    ? { customerId }
    : { merchantId: merchant._id };

  for (const rule of rules) {
    const cfg = rule.thresholdConfig || {};

    if (rule.code === 'HIGH_AMOUNT') {
      const threshold = Number(cfg.amountThreshold || 500000);
      const limitRatio = merchant?.perTransactionLimit
        ? amount / merchant.perTransactionLimit
        : 0;
      if (amount >= threshold || limitRatio >= 0.85) {
        rawScore += rule.weight;
        triggeredRules.push({
          ruleCode: rule.code,
          ruleName: rule.name,
          score: rule.weight,
          details: `Amount ${amount} exceeded threshold (${threshold}) or 85% of merchant per-txn limit`
        });
      }
    }

    if (rule.code === 'VELOCITY_BURST') {
      const windowMinutes = Number(cfg.windowMinutes || 5);
      const maxCount = Number(cfg.maxCount || 4);
      const since = new Date(now - windowMinutes * 60 * 1000);
      const q = Transaction.countDocuments({
        ...scopeFilter,
        type: 'PAYMENT',
        createdAt: { $gte: since }
      });
      if (session) q.session(session);
      const recentCount = await q;

      if (recentCount >= maxCount) {
        rawScore += rule.weight;
        triggeredRules.push({
          ruleCode: rule.code,
          ruleName: rule.name,
          score: rule.weight,
          details: `${recentCount + 1} payment attempts within ${windowMinutes} minutes`
        });
      }
    }

    if (rule.code === 'REPEATED_FAILURES') {
      const windowMinutes = Number(cfg.windowMinutes || 15);
      const failureThreshold = Number(cfg.failureThreshold || 3);
      const since = new Date(now - windowMinutes * 60 * 1000);
      const q = Transaction.countDocuments({
        ...scopeFilter,
        type: 'PAYMENT',
        status: 'FAILED',
        createdAt: { $gte: since }
      });
      if (session) q.session(session);
      const failCount = await q;

      if (failCount >= failureThreshold) {
        rawScore += rule.weight;
        triggeredRules.push({
          ruleCode: rule.code,
          ruleName: rule.name,
          score: rule.weight,
          details: `${failCount} failed transactions in the last ${windowMinutes} minutes`
        });
      }
    }

    if (rule.code === 'RAPID_FREQUENCY') {
      const minGapSeconds = Number(cfg.minGapSeconds || 10);
      const since = new Date(now - minGapSeconds * 1000);
      const q = Transaction.findOne({
        ...scopeFilter,
        type: 'PAYMENT',
        createdAt: { $gte: since }
      })
        .sort({ createdAt: -1 })
        .select('_id createdAt')
        .lean();
      if (session) q.session(session);
      const latest = await q;

      if (latest) {
        rawScore += rule.weight;
        triggeredRules.push({
          ruleCode: rule.code,
          ruleName: rule.name,
          score: rule.weight,
          details: `Previous transaction occurred less than ${minGapSeconds}s ago`
        });
      }
    }

    if (rule.code === 'DUPLICATE_PATTERN') {
      const windowMinutes = Number(cfg.windowMinutes || 2);
      const duplicateCount = Number(cfg.duplicateCount || 2);
      const since = new Date(now - windowMinutes * 60 * 1000);
      const q = Transaction.countDocuments({
        ...scopeFilter,
        merchantId: merchant._id,
        amount,
        type: 'PAYMENT',
        createdAt: { $gte: since }
      });
      if (session) q.session(session);
      const sameAmountCount = await q;

      if (sameAmountCount >= duplicateCount) {
        rawScore += rule.weight;
        triggeredRules.push({
          ruleCode: rule.code,
          ruleName: rule.name,
          score: rule.weight,
          details: `${sameAmountCount + 1} identical-amount (${amount}) attempts in ${windowMinutes}m`
        });
      }
    }
  }

  if (simulationOutcome === 'HIGH_RISK_TEST' && rawScore < 70) {
    rawScore = 80;
    triggeredRules.push({
      ruleCode: 'HIGH_RISK_SIMULATION',
      ruleName: 'Simulated High-Risk Pattern',
      score: 80,
      details: 'Explicit HIGH_RISK_TEST simulation scenario triggered'
    });
  }

  const riskScore = Math.min(100, rawScore);
  let riskLevel = 'LOW';
  if (riskScore >= 65) riskLevel = 'HIGH';
  else if (riskScore >= 30) riskLevel = 'MEDIUM';

  const isFlagged = riskScore >= 30;

  return {
    riskScore,
    riskLevel,
    isFlagged,
    fraudStatus: isFlagged ? 'FLAGGED' : 'CLEAN',
    triggeredRules
  };
}

export async function createFraudAlertIfFlagged({
  riskAssessment,
  transaction,
  paymentOrder,
  merchant,
  customerId = null,
  session = null
}) {
  if (!riskAssessment?.isFlagged) return null;

  const docs = await FraudAlert.create(
    [
      {
        alertId: generatePrefixedId('FRD'),
        transactionId: transaction._id,
        paymentOrderId: paymentOrder._id,
        merchantId: merchant._id,
        customerId,
        riskScore: riskAssessment.riskScore,
        riskLevel: riskAssessment.riskLevel,
        triggeredRules: riskAssessment.triggeredRules,
        status: 'OPEN',
        decisionLog: [
          {
            action: 'OPENED',
            role: 'system',
            notes: `Automatically flagged with risk score ${riskAssessment.riskScore} (${riskAssessment.riskLevel})`,
            decidedAt: new Date()
          }
        ]
      }
    ],
    { session }
  );

  return docs[0];
}

export async function notifyFraudAlert(alert, merchant) {
  if (!alert) return;
  await createNotification({
    recipientUserId: merchant.userId,
    merchantId: merchant._id,
    type: 'FRAUD',
    title: `${alert.riskLevel} Risk Transaction Flagged`,
    message: `Alert ${alert.alertId} raised (Risk Score: ${alert.riskScore}/100) for review.`,
    severity: alert.riskLevel === 'HIGH' ? 'ERROR' : 'WARNING',
    metadata: { alertId: alert.alertId, riskScore: alert.riskScore, riskLevel: alert.riskLevel },
    socketEvent: 'fraud:alert',
    notifyAdmins: true
  });

  emitSocketEvent({
    merchantId: String(merchant._id),
    notifyAdmins: true,
    event: 'fraud:alert',
    payload: {
      alertId: alert.alertId,
      riskScore: alert.riskScore,
      riskLevel: alert.riskLevel,
      status: alert.status
    }
  });
}

export async function reviewFraudAlert({ alertId, action, notes = '', reviewer, reqMeta = {} }) {
  const validActions = ['UNDER_REVIEW', 'CONFIRMED_FRAUD', 'FALSE_POSITIVE', 'DISMISSED'];
  if (!validActions.includes(action)) {
    throw new BadRequestError(`Invalid fraud review action: ${action}`);
  }

  const alert = await FraudAlert.findOne({ alertId });
  if (!alert) {
    throw new NotFoundError('Fraud alert not found');
  }

  alert.status = action;
  alert.reviewedBy = reviewer._id;
  alert.reviewedAt = new Date();
  alert.decisionLog.push({
    action,
    decidedBy: reviewer._id,
    role: reviewer.role,
    notes,
    decidedAt: new Date()
  });
  await alert.save();

  let newFraudStatus = 'FLAGGED';
  if (action === 'CONFIRMED_FRAUD') newFraudStatus = 'CONFIRMED_FRAUD';
  else if (action === 'FALSE_POSITIVE' || action === 'DISMISSED') newFraudStatus = 'CLEARED';

  await Transaction.updateOne(
    { _id: alert.transactionId },
    { $set: { fraudStatus: newFraudStatus } }
  );

  await recordAuditLog({
    actorId: reviewer._id,
    actorRole: reviewer.role,
    action: `FRAUD_ALERT_${action}`,
    resourceType: 'FraudAlert',
    resourceId: alert.alertId,
    merchantId: alert.merchantId,
    ipAddress: reqMeta.ipAddress,
    userAgent: reqMeta.userAgent,
    requestId: reqMeta.requestId,
    details: { notes, riskScore: alert.riskScore, newFraudStatus }
  });

  emitSocketEvent({
    merchantId: String(alert.merchantId),
    notifyAdmins: true,
    event: 'fraud:updated',
    payload: { alertId: alert.alertId, status: alert.status, fraudStatus: newFraudStatus }
  });

  return alert;
}
