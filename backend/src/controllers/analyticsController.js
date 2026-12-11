import { getAnalyticsSummary } from '../services/analyticsService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getAnalytics(req, res, next) {
  try {
    const period = ['daily', 'weekly', 'monthly'].includes(req.query.period)
      ? req.query.period
      : 'daily';

    const data = await getAnalyticsSummary({
      merchantId: req.actor.role === 'merchant' ? req.merchant?._id : req.query.merchantId || null,
      customerId: req.actor.role === 'customer' ? req.customer?._id : null,
      period
    });

    return sendSuccess(res, { data });
  } catch (err) {
    return next(err);
  }
}
