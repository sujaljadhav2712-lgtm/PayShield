import mongoose from 'mongoose';
import {
  ALLOWED_PAYMENT_TRANSITIONS,
  Customer,
  Merchant,
  PaymentOrder,
  Transaction
} from '../models/index.js';
import { isReplicaSetSupported } from '../config/db.js';
import { generatePrefixedId } from '../utils/crypto.js';
import {
  BadRequestError,
  ForbiddenError,
  InvalidStateTransitionError,
  NotFoundError
} from '../utils/errors.js';
import {
  acquireIdempotency,
  completeIdempotency,
  failIdempotency
} from './idempotencyService.js';
import { postPaymentCaptureJournal } from './ledgerService.js';
import {
  createFraudAlertIfFlagged,
  evaluateTransactionRisk,
  notifyFraudAlert
} from './fraudService.js';
import { dispatchWebhookEvent } from './webhookService.js';
import { createNotification } from './notificationService.js';
import { emitSocketEvent } from './socketService.js';
import { recordAuditLog } from './auditService.js';

export async function runInTransaction(work) {
  if (!isReplicaSetSupported()) {
    return work(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export function assertValidTransition(currentStatus, targetStatus) {
  const allowed = ALLOWED_PAYMENT_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(targetStatus)) {
    throw new InvalidStateTransitionError(currentStatus, targetStatus);
  }
}

function applyTransition(order, targetStatus, reason = '') {
  assertValidTransition(order.status, targetStatus);
  order.status = targetStatus;
  order.statusHistory.push({
    status: targetStatus,
    reason,
    changedAt: new Date()
  });
}

export async function createPaymentOrder({
  merchantId,
  customerId = null,
  customerUserId = null,
  amount,
  currency = 'USD',
  description = 'Simulated payment order',
  metadata = {},
  idempotencyKey = null,
  actor = null,
  reqMeta = {}
}) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant) {
    throw new NotFoundError('Merchant not found', 'MERCHANT_NOT_FOUND');
  }
  if (merchant.status !== 'active') {
    throw new ForbiddenError('Merchant account is suspended', 'MERCHANT_SUSPENDED');
  }
  if (amount > merchant.perTransactionLimit) {
    throw new BadRequestError(
      `Amount exceeds merchant per-transaction limit (${merchant.perTransactionLimit})`,
      'PER_TXN_LIMIT_EXCEEDED'
    );
  }

  // Enforce daily volume limit
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const dailyAgg = await PaymentOrder.aggregate([
    {
      $match: {
        merchantId: merchant._id,
        status: { $in: ['SUCCESS', 'PROCESSING'] },
        createdAt: { $gte: startOfDay }
      }
    },
    { $group: { _id: null, total: { $sum: '$amount' } } }
  ]);
  const todayVolume = dailyAgg[0]?.total || 0;
  if (todayVolume + amount > merchant.dailyLimit) {
    throw new BadRequestError(
      'Merchant daily transaction volume limit exceeded',
      'DAILY_LIMIT_EXCEEDED'
    );
  }

  const idem = await acquireIdempotency({
    key: idempotencyKey,
    scopeId: merchant._id,
    operation: 'CREATE_PAYMENT',
    payload: {
      merchantId: String(merchant._id),
      customerId: customerId ? String(customerId) : null,
      amount,
      currency: currency.toUpperCase(),
      description,
      metadata
    }
  });

  if (idem.isReplay) {
    return { order: idem.body.order, isReplay: true, statusCode: idem.statusCode };
  }

  try {
    const order = await PaymentOrder.create({
      orderId: generatePrefixedId('ORD'),
      merchantId: merchant._id,
      customerId,
      customerUserId,
      amount,
      currency: currency.toUpperCase(),
      description,
      status: 'CREATED',
      statusHistory: [{ status: 'CREATED', reason: 'Payment order initialized' }],
      idempotencyKey: idempotencyKey || null,
      metadata
    });

    const responsePayload = { order: order.toJSON() };
    await completeIdempotency({
      recordId: idem.record?._id,
      statusCode: 201,
      body: responsePayload,
      resourceId: order.orderId
    });

    await recordAuditLog({
      actorId: actor?.userId || null,
      actorRole: actor?.role || 'merchant',
      actorType: actor?.actorType || 'USER',
      action: 'PAYMENT_ORDER_CREATED',
      resourceType: 'PaymentOrder',
      resourceId: order.orderId,
      merchantId: merchant._id,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
      requestId: reqMeta.requestId,
      details: { amount, currency: order.currency }
    });

    dispatchWebhookEvent({
      merchantId: merchant._id,
      eventType: 'payment.created',
      data: { order: order.toJSON() }
    });

    emitSocketEvent({
      merchantId: String(merchant._id),
      userId: customerUserId ? String(customerUserId) : null,
      notifyAdmins: true,
      event: 'payment:updated',
      payload: { orderId: order.orderId, status: order.status, amount: order.amount }
    });

    return { order: order.toJSON(), isReplay: false, statusCode: 201 };
  } catch (err) {
    await failIdempotency({ recordId: idem.record?._id });
    throw err;
  }
}

export async function processPayment({
  orderId,
  paymentMethod = 'CARD_SIM',
  cardLast4 = '4242',
  simulationOutcome = 'AUTO_SUCCESS',
  idempotencyKey = null,
  actor = null,
  reqMeta = {}
}) {
  const existingOrder = await PaymentOrder.findOne({ orderId });
  if (!existingOrder) {
    throw new NotFoundError('Payment order not found', 'PAYMENT_ORDER_NOT_FOUND');
  }

  // Ownership checks
  if (actor?.role === 'customer' && actor.customerId) {
    if (
      existingOrder.customerId &&
      String(existingOrder.customerId) !== String(actor.customerId)
    ) {
      throw new ForbiddenError('Cannot process another customer payment order');
    }
  }
  if (actor?.role === 'merchant' && actor.merchantId) {
    if (String(existingOrder.merchantId) !== String(actor.merchantId)) {
      throw new ForbiddenError('Cannot process another merchant payment order');
    }
  }

  const idem = await acquireIdempotency({
    key: idempotencyKey,
    scopeId: existingOrder.merchantId,
    operation: 'PROCESS_PAYMENT',
    payload: {
      orderId,
      paymentMethod,
      cardLast4,
      simulationOutcome
    }
  });

  if (idem.isReplay) {
    return { ...idem.body, isReplay: true, statusCode: idem.statusCode };
  }

  try {
    const txResult = await runInTransaction(async (session) => {
      const order = await PaymentOrder.findOne({ orderId }).session(session);
      if (!order) {
        throw new NotFoundError('Payment order not found');
      }

      const merchant = await Merchant.findById(order.merchantId).session(session);
      if (!merchant || merchant.status !== 'active') {
        throw new ForbiddenError('Merchant is suspended or missing');
      }

      // Attach customer if initiated by authenticated customer on an open merchant order
      let resolvedCustomerId = order.customerId;
      let resolvedCustomerUserId = order.customerUserId;
      if (!resolvedCustomerId && actor?.customerId) {
        resolvedCustomerId = actor.customerId;
        resolvedCustomerUserId = actor.userId;
        order.customerId = resolvedCustomerId;
        order.customerUserId = resolvedCustomerUserId;
      }

      // State transition validation: CREATED/PENDING -> PROCESSING -> SUCCESS/FAILED
      if (order.status === 'CREATED') {
        applyTransition(order, 'PENDING', 'Checkout initiated');
      }
      applyTransition(order, 'PROCESSING', `Processing via ${paymentMethod}`);

      const riskAssessment = await evaluateTransactionRisk({
        merchant,
        customerId: resolvedCustomerId,
        amount: order.amount,
        simulationOutcome,
        session
      });

      const failureOutcomes = {
        FORCE_FAIL: 'Simulated processor decline',
        INSUFFICIENT_FUNDS: 'Simulated insufficient funds decline',
        NETWORK_TIMEOUT: 'Simulated payment network timeout'
      };

      const isFailure = Boolean(failureOutcomes[simulationOutcome]);
      const feeAmount = isFailure ? 0 : Math.round((order.amount * merchant.feeBps) / 10000);
      const netMerchantAmount = isFailure ? 0 : order.amount - feeAmount;

      const txnDocs = await Transaction.create(
        [
          {
            transactionId: generatePrefixedId('TXN'),
            paymentOrderId: order._id,
            merchantId: merchant._id,
            customerId: resolvedCustomerId,
            type: 'PAYMENT',
            status: isFailure ? 'FAILED' : 'SUCCESS',
            amount: order.amount,
            feeAmount,
            netMerchantAmount,
            currency: order.currency,
            paymentMethod,
            cardLast4: cardLast4 || '4242',
            simulationOutcome,
            failureReason: isFailure ? failureOutcomes[simulationOutcome] : null,
            riskScore: riskAssessment.riskScore,
            riskLevel: riskAssessment.riskLevel,
            fraudStatus: riskAssessment.fraudStatus,
            processedAt: new Date()
          }
        ],
        { session }
      );
      const transaction = txnDocs[0];

      let journal = null;
      if (isFailure) {
        applyTransition(order, 'FAILED', failureOutcomes[simulationOutcome]);
        order.failureReason = failureOutcomes[simulationOutcome];
      } else {
        journal = await postPaymentCaptureJournal({
          merchant,
          customerId: resolvedCustomerId,
          paymentMethod,
          paymentOrderId: order._id,
          transactionId: transaction._id,
          amount: order.amount,
          feeAmount,
          currency: order.currency,
          session
        });
        transaction.journalRef = journal.journalRef;
        await transaction.save({ session });

        applyTransition(order, 'SUCCESS', 'Simulated payment captured and ledger posted');
        order.receiptNumber = generatePrefixedId('RCPT');
      }

      await order.save({ session });

      const fraudAlert = await createFraudAlertIfFlagged({
        riskAssessment,
        transaction,
        paymentOrder: order,
        merchant,
        customerId: resolvedCustomerId,
        session
      });

      return {
        order: order.toJSON(),
        transaction: transaction.toJSON(),
        merchant,
        journalRef: journal?.journalRef || null,
        fraudAlert
      };
    });

    const responseBody = {
      order: txResult.order,
      transaction: txResult.transaction,
      journalRef: txResult.journalRef,
      fraudAlert: txResult.fraudAlert ? txResult.fraudAlert.toJSON() : null
    };

    await completeIdempotency({
      recordId: idem.record?._id,
      statusCode: 200,
      body: responseBody,
      resourceId: txResult.transaction.transactionId
    });

    // Post-commit side effects (never roll back financial commit)
    const isSuccess = txResult.order.status === 'SUCCESS';
    dispatchWebhookEvent({
      merchantId: txResult.merchant._id,
      eventType: isSuccess ? 'payment.succeeded' : 'payment.failed',
      data: {
        order: txResult.order,
        transaction: txResult.transaction
      }
    });

    if (txResult.fraudAlert) {
      await notifyFraudAlert(txResult.fraudAlert, txResult.merchant);
      dispatchWebhookEvent({
        merchantId: txResult.merchant._id,
        eventType: 'fraud.flagged',
        data: {
          alert: txResult.fraudAlert.toJSON(),
          transactionId: txResult.transaction.transactionId
        }
      });
    }

    await createNotification({
      recipientUserId: txResult.merchant.userId,
      merchantId: txResult.merchant._id,
      type: 'PAYMENT',
      title: isSuccess ? 'Payment Succeeded' : 'Payment Failed',
      message: `Order ${txResult.order.orderId} (${txResult.order.amount} ${txResult.order.currency}) ${txResult.order.status}.`,
      severity: isSuccess ? 'SUCCESS' : 'WARNING',
      metadata: {
        orderId: txResult.order.orderId,
        transactionId: txResult.transaction.transactionId
      },
      socketEvent: 'payment:updated',
      notifyAdmins: true
    });

    if (txResult.order.customerUserId) {
      emitSocketEvent({
        userId: String(txResult.order.customerUserId),
        event: 'payment:updated',
        payload: {
          orderId: txResult.order.orderId,
          transactionId: txResult.transaction.transactionId,
          status: txResult.order.status
        }
      });
    }

    await recordAuditLog({
      actorId: actor?.userId || null,
      actorRole: actor?.role || 'system',
      actorType: actor?.actorType || 'USER',
      action: isSuccess ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED',
      resourceType: 'Transaction',
      resourceId: txResult.transaction.transactionId,
      merchantId: txResult.merchant._id,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
      requestId: reqMeta.requestId,
      status: isSuccess ? 'SUCCESS' : 'FAILURE',
      details: {
        orderId: txResult.order.orderId,
        amount: txResult.order.amount,
        riskScore: txResult.transaction.riskScore
      }
    });

    return { ...responseBody, isReplay: false, statusCode: 200 };
  } catch (err) {
    await failIdempotency({ recordId: idem.record?._id });
    throw err;
  }
}

export async function cancelPaymentOrder({ orderId, reason = 'Cancelled by user', actor, reqMeta = {} }) {
  const order = await PaymentOrder.findOne({ orderId });
  if (!order) {
    throw new NotFoundError('Payment order not found');
  }

  if (actor?.role === 'customer' && actor.customerId) {
    if (order.customerId && String(order.customerId) !== String(actor.customerId)) {
      throw new ForbiddenError('Cannot cancel another customer payment order');
    }
  }
  if (actor?.role === 'merchant' && actor.merchantId) {
    if (String(order.merchantId) !== String(actor.merchantId)) {
      throw new ForbiddenError('Cannot cancel another merchant payment order');
    }
  }

  applyTransition(order, 'CANCELLED', reason);
  order.failureReason = reason;
  await order.save();

  dispatchWebhookEvent({
    merchantId: order.merchantId,
    eventType: 'payment.cancelled',
    data: { order: order.toJSON() }
  });

  emitSocketEvent({
    merchantId: String(order.merchantId),
    userId: order.customerUserId ? String(order.customerUserId) : null,
    notifyAdmins: true,
    event: 'payment:updated',
    payload: { orderId: order.orderId, status: order.status }
  });

  await recordAuditLog({
    actorId: actor?.userId || null,
    actorRole: actor?.role || 'user',
    action: 'PAYMENT_ORDER_CANCELLED',
    resourceType: 'PaymentOrder',
    resourceId: order.orderId,
    merchantId: order.merchantId,
    ipAddress: reqMeta.ipAddress,
    userAgent: reqMeta.userAgent,
    requestId: reqMeta.requestId,
    details: { reason }
  });

  return order.toJSON();
}
