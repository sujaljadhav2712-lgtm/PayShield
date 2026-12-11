import { AuditLog, LedgerAccount, LedgerEntry, Merchant, User } from '../models/index.js';
import { computeAccountBalance } from '../services/ledgerService.js';
import { recordAuditLog } from '../services/auditService.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { NotFoundError } from '../utils/errors.js';

export async function listUsers(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.role) filter.role = req.query.role;
    if (req.query.status) filter.status = req.query.status;

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { users },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateUserStatus(req, res, next) {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status } },
      { new: true }
    );
    if (!user) throw new NotFoundError('User not found');

    await recordAuditLog({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: `USER_STATUS_${req.body.status.toUpperCase()}`,
      resourceType: 'User',
      resourceId: user._id,
      ipAddress: req.reqMeta.ipAddress,
      userAgent: req.reqMeta.userAgent,
      requestId: req.reqMeta.requestId
    });

    return sendSuccess(res, { message: 'User status updated', data: { user } });
  } catch (err) {
    return next(err);
  }
}

export async function listAllMerchants(req, res, next) {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.onboardingStatus) filter.onboardingStatus = req.query.onboardingStatus;

    const merchants = await Merchant.find(filter)
      .populate('userId', 'name email status')
      .sort({ createdAt: -1 })
      .lean();

    return sendSuccess(res, { data: { merchants } });
  } catch (err) {
    return next(err);
  }
}

export async function updateMerchantAdmin(req, res, next) {
  try {
    const merchant = await Merchant.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!merchant) throw new NotFoundError('Merchant not found');

    await recordAuditLog({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'ADMIN_MERCHANT_UPDATED',
      resourceType: 'Merchant',
      resourceId: merchant.merchantCode,
      merchantId: merchant._id,
      ipAddress: req.reqMeta.ipAddress,
      userAgent: req.reqMeta.userAgent,
      requestId: req.reqMeta.requestId,
      details: req.body
    });

    return sendSuccess(res, { message: 'Merchant updated', data: { merchant } });
  } catch (err) {
    return next(err);
  }
}

export async function listAuditLogs(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.action) filter.action = { $regex: req.query.action, $options: 'i' };
    if (req.query.resourceType) filter.resourceType = req.query.resourceType;
    if (req.query.actorRole) filter.actorRole = req.query.actorRole;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('actorId', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter)
    ]);

    return sendSuccess(res, {
      data: { logs },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listPlatformLedger(req, res, next) {
  try {
    const accounts = await LedgerAccount.find().sort({ ownerType: 1, accountCode: 1 }).lean();
    const accountsWithLive = await Promise.all(
      accounts.map(async (acc) => ({
        ...acc,
        liveBalance: await computeAccountBalance(acc._id, acc.type)
      }))
    );

    const recentEntries = await LedgerEntry.find()
      .sort({ postedAt: -1 })
      .limit(50)
      .lean();

    return sendSuccess(res, {
      data: {
        accounts: accountsWithLive,
        recentEntries
      }
    });
  } catch (err) {
    return next(err);
  }
}
