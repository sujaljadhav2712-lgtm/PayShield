import { Refund } from '../models/index.js';
import { createRefund } from '../services/refundService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function issueRefund(req, res, next) {
  try {
    const idempotencyKey =
      req.headers['idempotency-key'] || req.body.idempotencyKey || null;

    const result = await createRefund({
      orderId: req.params.orderId,
      amount: req.body.amount,
      reason: req.body.reason,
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
        ? 'Idempotent replay: returning original refund'
        : 'Refund processed successfully',
      data: {
        refund: result.refund,
        order: result.order,
        refundTransaction: result.refundTransaction,
        journalRef: result.journalRef
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listRefunds(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.actor.role === 'merchant' && req.merchant) {
      filter.merchantId = req.merchant._id;
    } else if (req.actor.role === 'customer' && req.customer) {
      filter.requestedBy = req.user._id;
    }

    if (req.query.status) filter.status = req.query.status;

    const [refunds, total] = await Promise.all([
      Refund.find(filter)
        .populate('paymentOrderId', 'orderId amount refundedAmount currency status')
        .populate('merchantId', 'businessName merchantCode')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Refund.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { refunds },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    return next(err);
  }
}
