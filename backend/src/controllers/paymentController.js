import {
  FraudAlert,
  LedgerEntry,
  Merchant,
  PaymentOrder,
  Refund,
  Transaction
} from '../models/index.js';
import {
  cancelPaymentOrder,
  createPaymentOrder,
  processPayment
} from '../services/paymentService.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';

export async function createOrder(req, res, next) {
  try {
    const idempotencyKey =
      req.headers['idempotency-key'] || req.body.idempotencyKey || null;

    let merchantId = req.merchant?._id || req.body.merchantId;
    if (!merchantId) {
      throw new BadRequestError('merchantId is required to create a payment order');
    }

    // Merchants can only create orders for themselves
    if (req.actor.role === 'merchant' && req.merchant) {
      merchantId = req.merchant._id;
    }

    const result = await createPaymentOrder({
      merchantId,
      customerId: req.customer?._id || null,
      customerUserId: req.customer ? req.user._id : null,
      amount: req.body.amount,
      currency: req.body.currency,
      description: req.body.description,
      metadata: req.body.metadata,
      idempotencyKey,
      actor: req.actor,
      reqMeta: req.reqMeta
    });

    if (result.isReplay) {
      res.setHeader('X-Idempotent-Replay', 'true');
    }

    return sendSuccess(res, {
      statusCode: result.statusCode,
      message: result.isReplay
        ? 'Idempotent replay: returning original payment order'
        : 'Payment order created',
      data: { order: result.order }
    });
  } catch (err) {
    return next(err);
  }
}

export async function executePayment(req, res, next) {
  try {
    const idempotencyKey =
      req.headers['idempotency-key'] || req.body.idempotencyKey || null;

    const result = await processPayment({
      orderId: req.params.orderId,
      paymentMethod: req.body.paymentMethod,
      cardLast4: req.body.cardLast4,
      simulationOutcome: req.body.simulationOutcome,
      idempotencyKey,
      actor: req.actor,
      reqMeta: req.reqMeta
    });

    if (result.isReplay) {
      res.setHeader('X-Idempotent-Replay', 'true');
    }

    return sendSuccess(res, {
      statusCode: result.statusCode,
      message: result.isReplay
        ? 'Idempotent replay: returning original payment result'
        : `Payment ${result.order.status.toLowerCase()}`,
      data: {
        order: result.order,
        transaction: result.transaction,
        journalRef: result.journalRef,
        fraudAlert: result.fraudAlert
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function cancelOrder(req, res, next) {
  try {
    const order = await cancelPaymentOrder({
      orderId: req.params.orderId,
      reason: req.body.reason,
      actor: req.actor,
      reqMeta: req.reqMeta
    });
    return sendSuccess(res, {
      message: 'Payment order cancelled',
      data: { order }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listTransactions(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.actor.role === 'merchant' && req.merchant) {
      filter.merchantId = req.merchant._id;
    } else if (req.actor.role === 'customer' && req.customer) {
      filter.customerId = req.customer._id;
    } else if (req.query.merchantId && req.actor.role === 'admin') {
      filter.merchantId = req.query.merchantId;
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.type) filter.type = req.query.type;
    if (req.query.riskLevel) filter.riskLevel = req.query.riskLevel;
    if (req.query.paymentMethod) filter.paymentMethod = req.query.paymentMethod;
    if (req.query.search) {
      filter.transactionId = { $regex: req.query.search, $options: 'i' };
    }

    const [transactions, total] = await Promise.all([
      Transaction.find(filter)
        .populate('paymentOrderId', 'orderId description status refundedAmount refundStatus receiptNumber')
        .populate('merchantId', 'businessName merchantCode')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Transaction.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { transactions },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listPaymentOrders(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.actor.role === 'merchant' && req.merchant) {
      filter.merchantId = req.merchant._id;
    } else if (req.actor.role === 'customer' && req.customer) {
      filter.customerId = req.customer._id;
    }

    if (req.query.status) filter.status = req.query.status;

    const [orders, total] = await Promise.all([
      PaymentOrder.find(filter)
        .populate('merchantId', 'businessName merchantCode')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PaymentOrder.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { orders },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    return next(err);
  }
}

export async function getTransactionDetail(req, res, next) {
  try {
    const idParam = req.params.id;
    const txn = await Transaction.findOne({
      $or: [{ transactionId: idParam }, ...(idParam.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: idParam }] : [])]
    })
      .populate('paymentOrderId')
      .populate('merchantId', 'businessName merchantCode supportEmail');

    let order = txn?.paymentOrderId || null;
    if (!txn) {
      order = await PaymentOrder.findOne({ orderId: idParam }).populate(
        'merchantId',
        'businessName merchantCode supportEmail'
      );
      if (!order) throw new NotFoundError('Transaction or payment order not found');
    }

    const ownerMerchantId = String(txn?.merchantId?._id || order.merchantId?._id || order.merchantId);
    const ownerCustomerId = txn?.customerId ? String(txn.customerId) : order?.customerId ? String(order.customerId) : null;

    if (req.actor.role === 'merchant' && String(req.merchant?._id) !== ownerMerchantId) {
      throw new ForbiddenError('Access denied to this transaction');
    }
    if (req.actor.role === 'customer' && String(req.customer?._id) !== ownerCustomerId) {
      throw new ForbiddenError('Access denied to this transaction');
    }

    const orderObjectId = order?._id;
    const [relatedTxns, ledgerEntries, refunds, fraudAlerts] = await Promise.all([
      Transaction.find({ paymentOrderId: orderObjectId }).sort({ createdAt: 1 }).lean(),
      LedgerEntry.find({ paymentOrderId: orderObjectId }).sort({ postedAt: 1 }).lean(),
      Refund.find({ paymentOrderId: orderObjectId }).sort({ createdAt: -1 }).lean(),
      FraudAlert.find({ paymentOrderId: orderObjectId }).sort({ createdAt: -1 }).lean()
    ]);

    return sendSuccess(res, {
      data: {
        transaction: txn,
        order,
        relatedTransactions: relatedTxns,
        ledgerEntries,
        refunds,
        fraudAlerts
      }
    });
  } catch (err) {
    return next(err);
  }
}
