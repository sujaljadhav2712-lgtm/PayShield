import { Merchant, PaymentOrder, Refund, Transaction } from '../models/index.js';
import { generatePrefixedId } from '../utils/crypto.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError
} from '../utils/errors.js';
import {
  acquireIdempotency,
  completeIdempotency,
  failIdempotency
} from './idempotencyService.js';
import { postRefundJournal } from './ledgerService.js';
import { dispatchWebhookEvent } from './webhookService.js';
import { createNotification } from './notificationService.js';
import { emitSocketEvent } from './socketService.js';
import { recordAuditLog } from './auditService.js';
import { assertValidTransition, runInTransaction } from './paymentService.js';

export async function createRefund({
  orderId,
  amount,
  reason = 'Customer refund request',
  idempotencyKey = null,
  actor,
  reqMeta = {}
}) {
  const existingOrder = await PaymentOrder.findOne({ orderId });
  if (!existingOrder) {
    throw new NotFoundError('Payment order not found');
  }

  if (actor.role === 'merchant' && actor.merchantId) {
    if (String(existingOrder.merchantId) !== String(actor.merchantId)) {
      throw new ForbiddenError('Cannot refund another merchant order');
    }
  }
  if (actor.role === 'customer' && actor.customerId) {
    if (String(existingOrder.customerId) !== String(actor.customerId)) {
      throw new ForbiddenError('Cannot refund another customer order');
    }
  }

  const requestedAmount = amount ?? existingOrder.amount - existingOrder.refundedAmount;

  const idem = await acquireIdempotency({
    key: idempotencyKey,
    scopeId: existingOrder.merchantId,
    operation: 'CREATE_REFUND',
    payload: {
      orderId,
      amount: requestedAmount,
      reason
    }
  });

  if (idem.isReplay) {
    return { ...idem.body, isReplay: true, statusCode: idem.statusCode };
  }

  try {
    const txResult = await runInTransaction(async (session) => {
      const order = await PaymentOrder.findOne({ orderId }).session(session);
      if (!order) throw new NotFoundError('Payment order not found');

      if (order.status !== 'SUCCESS') {
        throw new ConflictError(
          `Only SUCCESS payment orders can be refunded (current status: ${order.status})`,
          'REFUND_NOT_ELIGIBLE'
        );
      }

      const remainingRefundable = order.amount - order.refundedAmount;
      if (remainingRefundable <= 0) {
        throw new ConflictError('Payment order is already fully refunded', 'ALREADY_REFUNDED');
      }

      if (!Number.isInteger(requestedAmount) || requestedAmount <= 0) {
        throw new BadRequestError('Refund amount must be a positive integer in minor units');
      }

      if (requestedAmount > remainingRefundable) {
        throw new BadRequestError(
          `Refund amount (${requestedAmount}) exceeds remaining refundable balance (${remainingRefundable})`,
          'REFUND_EXCEEDS_PAYMENT'
        );
      }

      const originalTxn = await Transaction.findOne({
        paymentOrderId: order._id,
        type: 'PAYMENT',
        status: 'SUCCESS'
      }).session(session);

      if (!originalTxn) {
        throw new NotFoundError('Original successful payment transaction not found');
      }

      const merchant = await Merchant.findById(order.merchantId).session(session);
      if (!merchant) throw new NotFoundError('Merchant not found');

      const isFullRefund = requestedAmount === remainingRefundable && order.refundedAmount === 0;
      const refundType =
        order.refundedAmount + requestedAmount === order.amount ? 'FULL' : 'PARTIAL';

      // Proportional fee reversal so full refunds net merchant & fee accounts to 0
      const feeReversal = isFullRefund
        ? originalTxn.feeAmount
        : Math.floor((requestedAmount * originalTxn.feeAmount) / originalTxn.amount);

      const refundDocs = await Refund.create(
        [
          {
            refundId: generatePrefixedId('REF'),
            paymentOrderId: order._id,
            transactionId: originalTxn._id,
            merchantId: merchant._id,
            requestedBy: actor.userId,
            amount: requestedAmount,
            currency: order.currency,
            refundType,
            reason,
            status: 'PROCESSING'
          }
        ],
        { session }
      );
      const refund = refundDocs[0];

      const journal = await postRefundJournal({
        merchant,
        customerId: order.customerId,
        paymentMethod: originalTxn.paymentMethod,
        paymentOrderId: order._id,
        transactionId: originalTxn._id,
        refundId: refund._id,
        refundAmount: requestedAmount,
        feeReversal,
        currency: order.currency,
        session
      });

      refund.status = 'SUCCESS';
      refund.journalRef = journal.journalRef;
      refund.processedAt = new Date();
      await refund.save({ session });

      const refundTxnDocs = await Transaction.create(
        [
          {
            transactionId: generatePrefixedId('TXN'),
            paymentOrderId: order._id,
            merchantId: merchant._id,
            customerId: order.customerId,
            type: 'REFUND',
            status: 'REFUNDED',
            amount: requestedAmount,
            feeAmount: feeReversal,
            netMerchantAmount: requestedAmount - feeReversal,
            currency: order.currency,
            paymentMethod: originalTxn.paymentMethod,
            cardLast4: originalTxn.cardLast4,
            journalRef: journal.journalRef,
            processedAt: new Date()
          }
        ],
        { session }
      );

      order.refundedAmount += requestedAmount;
      if (order.refundedAmount === order.amount) {
        assertValidTransition(order.status, 'REFUNDED');
        order.status = 'REFUNDED';
        order.refundStatus = 'FULL';
        order.statusHistory.push({
          status: 'REFUNDED',
          reason: `Full refund processed (${refund.refundId})`,
          changedAt: new Date()
        });
      } else {
        order.refundStatus = 'PARTIAL';
        order.statusHistory.push({
          status: 'SUCCESS',
          reason: `Partial refund ${requestedAmount} processed (${refund.refundId})`,
          changedAt: new Date()
        });
      }
      await order.save({ session });

      return {
        refund: refund.toJSON(),
        order: order.toJSON(),
        refundTransaction: refundTxnDocs[0].toJSON(),
        journalRef: journal.journalRef,
        merchant
      };
    });

    const responseBody = {
      refund: txResult.refund,
      order: txResult.order,
      refundTransaction: txResult.refundTransaction,
      journalRef: txResult.journalRef
    };

    await completeIdempotency({
      recordId: idem.record?._id,
      statusCode: 201,
      body: responseBody,
      resourceId: txResult.refund.refundId
    });

    dispatchWebhookEvent({
      merchantId: txResult.merchant._id,
      eventType: 'refund.succeeded',
      data: {
        refund: txResult.refund,
        order: txResult.order
      }
    });

    await createNotification({
      recipientUserId: txResult.merchant.userId,
      merchantId: txResult.merchant._id,
      type: 'REFUND',
      title: 'Refund Processed',
      message: `Refund ${txResult.refund.refundId} for ${txResult.refund.amount} ${txResult.refund.currency} completed.`,
      severity: 'INFO',
      metadata: { refundId: txResult.refund.refundId, orderId: txResult.order.orderId },
      socketEvent: 'refund:processed',
      notifyAdmins: true
    });

    if (txResult.order.customerUserId) {
      emitSocketEvent({
        userId: String(txResult.order.customerUserId),
        event: 'refund:processed',
        payload: { refundId: txResult.refund.refundId, orderId: txResult.order.orderId }
      });
    }

    await recordAuditLog({
      actorId: actor.userId,
      actorRole: actor.role,
      actorType: actor.actorType || 'USER',
      action: 'REFUND_PROCESSED',
      resourceType: 'Refund',
      resourceId: txResult.refund.refundId,
      merchantId: txResult.merchant._id,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
      requestId: reqMeta.requestId,
      details: {
        orderId: txResult.order.orderId,
        amount: txResult.refund.amount,
        refundType: txResult.refund.refundType
      }
    });

    return { ...responseBody, isReplay: false, statusCode: 201 };
  } catch (err) {
    await failIdempotency({ recordId: idem.record?._id });
    throw err;
  }
}
