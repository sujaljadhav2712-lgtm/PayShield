import { ApiKey, LedgerAccount, LedgerEntry, Merchant } from '../models/index.js';
import { generateRandomToken, sha256 } from '../utils/crypto.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { computeAccountBalance, ensureMerchantAccount } from '../services/ledgerService.js';
import { recordAuditLog } from '../services/auditService.js';

export async function listActiveMerchants(_req, res, next) {
  try {
    const merchants = await Merchant.find({ status: 'active' })
      .select('_id merchantCode businessName businessType settlementCurrency onboardingStatus perTransactionLimit isSeededDemo')
      .sort({ businessName: 1 })
      .lean();
    return sendSuccess(res, { data: { merchants } });
  } catch (err) {
    return next(err);
  }
}

export async function getMerchantProfile(req, res, next) {
  try {
    if (!req.merchant) throw new NotFoundError('Merchant profile not found');
    const account = await ensureMerchantAccount(
      req.merchant._id,
      req.merchant.businessName,
      req.merchant.settlementCurrency
    );
    const liveBalance = await computeAccountBalance(account._id, account.type);

    return sendSuccess(res, {
      data: {
        merchant: req.merchant,
        ledgerAccount: {
          ...account.toJSON(),
          liveBalance
        }
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function submitMerchantOnboarding(req, res, next) {
  try {
    if (!req.merchant) throw new NotFoundError('Merchant profile not found');
    Object.assign(req.merchant, req.body);
    if (req.merchant.onboardingStatus === 'pending' || req.merchant.onboardingStatus === 'rejected') {
      req.merchant.onboardingStatus = 'submitted';
    }
    await req.merchant.save();

    await recordAuditLog({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'MERCHANT_ONBOARDING_UPDATED',
      resourceType: 'Merchant',
      resourceId: req.merchant.merchantCode,
      merchantId: req.merchant._id,
      ipAddress: req.reqMeta.ipAddress,
      userAgent: req.reqMeta.userAgent,
      requestId: req.reqMeta.requestId
    });

    return sendSuccess(res, {
      message: 'Merchant onboarding profile updated',
      data: { merchant: req.merchant }
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMerchantLedger(req, res, next) {
  try {
    if (!req.merchant) throw new ForbiddenError('Merchant context required');
    const account = await ensureMerchantAccount(
      req.merchant._id,
      req.merchant.businessName,
      req.merchant.settlementCurrency
    );
    const liveBalance = await computeAccountBalance(account._id, account.type);

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const skip = (page - 1) * limit;

    const [entries, total] = await Promise.all([
      LedgerEntry.find({ accountId: account._id })
        .sort({ postedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      LedgerEntry.countDocuments({ accountId: account._id })
    ]);

    return sendSuccess(res, {
      data: {
        account: { ...account.toJSON(), liveBalance },
        entries
      },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listApiKeys(req, res, next) {
  try {
    const keys = await ApiKey.find({ merchantId: req.merchant._id })
      .sort({ createdAt: -1 })
      .lean();
    return sendSuccess(res, { data: { apiKeys: keys } });
  } catch (err) {
    return next(err);
  }
}

export async function createApiKey(req, res, next) {
  try {
    const { name, scopes } = req.body;
    const rawSecret = `ps_live_${generateRandomToken(24)}`;
    const keyPrefix = rawSecret.slice(0, 16);
    const keyHash = sha256(rawSecret);

    const apiKey = await ApiKey.create({
      merchantId: req.merchant._id,
      name,
      keyPrefix,
      keyHash,
      scopes,
      createdBy: req.user._id
    });

    await recordAuditLog({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'API_KEY_CREATED',
      resourceType: 'ApiKey',
      resourceId: keyPrefix,
      merchantId: req.merchant._id,
      ipAddress: req.reqMeta.ipAddress,
      userAgent: req.reqMeta.userAgent,
      requestId: req.reqMeta.requestId,
      details: { name, scopes }
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'API key generated. Save this secret now; it will not be shown again.',
      data: {
        apiKey: apiKey.toJSON(),
        rawKey: rawSecret
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function revokeApiKey(req, res, next) {
  try {
    const key = await ApiKey.findOne({ _id: req.params.id, merchantId: req.merchant._id });
    if (!key) throw new NotFoundError('API key not found');

    key.status = 'REVOKED';
    key.revokedBy = req.user._id;
    key.revokedAt = new Date();
    await key.save();

    await recordAuditLog({
      actorId: req.user._id,
      actorRole: req.user.role,
      action: 'API_KEY_REVOKED',
      resourceType: 'ApiKey',
      resourceId: key.keyPrefix,
      merchantId: req.merchant._id,
      ipAddress: req.reqMeta.ipAddress,
      userAgent: req.reqMeta.userAgent,
      requestId: req.reqMeta.requestId
    });

    return sendSuccess(res, { message: 'API key revoked', data: { apiKey: key } });
  } catch (err) {
    return next(err);
  }
}
