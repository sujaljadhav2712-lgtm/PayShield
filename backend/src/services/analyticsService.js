import mongoose from 'mongoose';
import { FraudAlert, Merchant, Refund, Transaction } from '../models/index.js';

export async function getAnalyticsSummary({ merchantId = null, customerId = null, period = 'daily' }) {
  const match = {};
  if (merchantId) match.merchantId = new mongoose.Types.ObjectId(merchantId);
  if (customerId) match.customerId = new mongoose.Types.ObjectId(customerId);

  const [txnAgg, refundAgg, fraudAgg] = await Promise.all([
    Transaction.aggregate([
      { $match: { ...match, type: 'PAYMENT' } },
      {
        $group: {
          _id: null,
          totalTransactions: { $sum: 1 },
          successfulCount: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] }
          },
          failedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] }
          },
          totalProcessedAmount: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, '$amount', 0] }
          },
          totalFeeAmount: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, '$feeAmount', 0] }
          },
          totalVolumeAttempted: { $sum: '$amount' }
        }
      }
    ]),
    Refund.aggregate([
      { $match: { ...(merchantId ? { merchantId: new mongoose.Types.ObjectId(merchantId) } : {}), status: 'SUCCESS' } },
      {
        $group: {
          _id: null,
          refundCount: { $sum: 1 },
          totalRefundedAmount: { $sum: '$amount' }
        }
      }
    ]),
    FraudAlert.aggregate([
      { $match: merchantId ? { merchantId: new mongoose.Types.ObjectId(merchantId) } : {} },
      {
        $group: {
          _id: '$riskLevel',
          count: { $sum: 1 }
        }
      }
    ])
  ]);

  const stats = txnAgg[0] || {
    totalTransactions: 0,
    successfulCount: 0,
    failedCount: 0,
    totalProcessedAmount: 0,
    totalFeeAmount: 0,
    totalVolumeAttempted: 0
  };
  const refundStats = refundAgg[0] || { refundCount: 0, totalRefundedAmount: 0 };

  const successRate =
    stats.totalTransactions > 0
      ? Number(((stats.successfulCount / stats.totalTransactions) * 100).toFixed(2))
      : 0;

  const fraudByLevel = { LOW: 0, MEDIUM: 0, HIGH: 0 };
  for (const row of fraudAgg) {
    fraudByLevel[row._id] = row.count;
  }

  // Time series trends
  let dateFormat = '%Y-%m-%d';
  if (period === 'weekly') dateFormat = '%Y-W%V';
  if (period === 'monthly') dateFormat = '%Y-%m';

  const trends = await Transaction.aggregate([
    { $match: { ...match, type: 'PAYMENT' } },
    {
      $group: {
        _id: { $dateToString: { format: dateFormat, date: '$createdAt' } },
        totalCount: { $sum: 1 },
        successCount: { $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] } },
        failedCount: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } },
        processedVolume: {
          $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, '$amount', 0] }
        }
      }
    },
    { $sort: { _id: 1 } },
    { $limit: 30 }
  ]);

  // Payment method distribution
  const methodBreakdown = await Transaction.aggregate([
    { $match: { ...match, type: 'PAYMENT', status: 'SUCCESS' } },
    {
      $group: {
        _id: '$paymentMethod',
        count: { $sum: 1 },
        volume: { $sum: '$amount' }
      }
    }
  ]);

  // Top merchants (admin view only)
  let merchantPerformance = [];
  if (!merchantId && !customerId) {
    merchantPerformance = await Transaction.aggregate([
      { $match: { type: 'PAYMENT' } },
      {
        $group: {
          _id: '$merchantId',
          totalCount: { $sum: 1 },
          successCount: { $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, 1, 0] } },
          processedVolume: {
            $sum: { $cond: [{ $eq: ['$status', 'SUCCESS'] }, '$amount', 0] }
          }
        }
      },
      { $sort: { processedVolume: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: Merchant.collection.name,
          localField: '_id',
          foreignField: '_id',
          as: 'merchant'
        }
      },
      { $unwind: { path: '$merchant', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          merchantId: '$_id',
          businessName: { $ifNull: ['$merchant.businessName', 'Unknown Merchant'] },
          totalCount: 1,
          successCount: 1,
          processedVolume: 1
        }
      }
    ]);
  }

  return {
    overview: {
      ...stats,
      successRate,
      refundCount: refundStats.refundCount,
      totalRefundedAmount: refundStats.totalRefundedAmount,
      fraudAlertsTotal: fraudByLevel.LOW + fraudByLevel.MEDIUM + fraudByLevel.HIGH,
      fraudByLevel
    },
    trends: trends.map((t) => ({
      period: t._id,
      totalCount: t.totalCount,
      successCount: t.successCount,
      failedCount: t.failedCount,
      processedVolume: t.processedVolume
    })),
    methodBreakdown: methodBreakdown.map((m) => ({
      method: m._id,
      count: m.count,
      volume: m.volume
    })),
    merchantPerformance
  };
}
