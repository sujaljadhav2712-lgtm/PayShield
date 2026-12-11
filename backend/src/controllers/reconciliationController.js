import { ReconciliationReport } from '../models/index.js';
import { runReconciliation } from '../services/reconciliationService.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { NotFoundError } from '../utils/errors.js';

export async function triggerReconciliation(req, res, next) {
  try {
    const report = await runReconciliation({
      startDate: req.body.startDate,
      endDate: req.body.endDate,
      notes: req.body.notes,
      runByUserId: req.user._id,
      reqMeta: req.reqMeta
    });

    return sendSuccess(res, {
      statusCode: 201,
      message:
        report.discrepancyCount === 0
          ? 'Reconciliation completed with 0 discrepancies'
          : `Reconciliation completed with ${report.discrepancyCount} discrepancy(ies)`,
      data: { report }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listReconciliationReports(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 15)));
    const skip = (page - 1) * limit;

    const [reports, total] = await Promise.all([
      ReconciliationReport.find()
        .populate('runBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ReconciliationReport.countDocuments()
    ]);

    return sendSuccess(res, {
      data: { reports },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    return next(err);
  }
}

export async function getReconciliationReport(req, res, next) {
  try {
    const report = await ReconciliationReport.findOne({ reportId: req.params.reportId })
      .populate('runBy', 'name email')
      .lean();
    if (!report) throw new NotFoundError('Reconciliation report not found');

    return sendSuccess(res, { data: { report } });
  } catch (err) {
    return next(err);
  }
}
