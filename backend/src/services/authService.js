import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, Merchant, Customer } from '../models/index.js';
import { env } from '../config/env.js';
import { generatePrefixedId, generateRandomToken, sha256 } from '../utils/crypto.js';
import {
  BadRequestError,
  ConflictError,
  LockedError,
  NotFoundError,
  UnauthorizedError
} from '../utils/errors.js';
import {
  ensureCustomerWalletAccount,
  ensureMerchantAccount,
  postWalletTopupJournal
} from './ledgerService.js';
import { recordAuditLog } from './auditService.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const REFRESH_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      role: user.role,
      name: user.name
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn }
  );
}

export function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      type: 'refresh',
      jti: generateRandomToken(12)
    },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );
}

export async function registerUser({
  name,
  email,
  password,
  role = 'customer',
  businessName,
  businessType,
  website,
  phone,
  reqMeta = {}
}) {
  if (!['customer', 'merchant'].includes(role)) {
    throw new BadRequestError('Public registration only supports customer or merchant roles');
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({
    name,
    email: normalizedEmail,
    passwordHash,
    role
  });

  let merchant = null;
  let customer = null;

  if (role === 'merchant') {
    merchant = await Merchant.create({
      userId: user._id,
      merchantCode: generatePrefixedId('MER'),
      businessName: businessName || `${name}'s Business`,
      legalName: businessName || `${name}'s Business`,
      businessType: businessType || 'ecommerce',
      website: website || '',
      supportEmail: normalizedEmail,
      onboardingStatus: 'pending'
    });
    await ensureMerchantAccount(merchant._id, merchant.businessName, env.defaultCurrency);
  } else {
    customer = await Customer.create({
      userId: user._id,
      customerCode: generatePrefixedId('CUS'),
      phone: phone || ''
    });
    await ensureCustomerWalletAccount(customer._id, env.defaultCurrency);
    // Provide initial simulated wallet funding ($1,000.00) for new customers to test WALLET_SIM
    await postWalletTopupJournal({
      customerId: customer._id,
      amount: 100000,
      currency: env.defaultCurrency,
      description: 'Initial simulated customer wallet balance'
    });
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  await User.updateOne(
    { _id: user._id },
    {
      $push: {
        refreshTokens: {
          tokenHash: sha256(refreshToken),
          expiresAt: new Date(Date.now() + REFRESH_EXPIRY_MS),
          userAgent: reqMeta.userAgent || ''
        }
      },
      $set: { lastLoginAt: new Date() }
    }
  );

  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'USER_REGISTERED',
    resourceType: 'User',
    resourceId: user._id,
    merchantId: merchant?._id || null,
    ipAddress: reqMeta.ipAddress,
    userAgent: reqMeta.userAgent,
    requestId: reqMeta.requestId,
    details: { role, email: normalizedEmail }
  });

  return { user: user.toJSON(), merchant, customer, accessToken, refreshToken };
}

export async function loginUser({ email, password, reqMeta = {} }) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash +refreshTokens'
  );

  if (!user) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (user.status === 'suspended') {
    throw new UnauthorizedError('This account has been suspended', 'ACCOUNT_SUSPENDED');
  }

  if (user.isLocked()) {
    const minutesLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new LockedError(
      `Account temporarily locked due to repeated failed logins. Try again in ${minutesLeft} minute(s).`,
      'ACCOUNT_LOCKED',
      { lockUntil: user.lockUntil }
    );
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
    }
    await user.save();

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      action: 'LOGIN_FAILED',
      resourceType: 'User',
      resourceId: user._id,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
      requestId: reqMeta.requestId,
      status: 'FAILURE',
      details: { failedLoginAttempts: user.failedLoginAttempts }
    });

    if (user.isLocked()) {
      throw new LockedError(
        'Too many failed login attempts. Account locked for 15 minutes.',
        'ACCOUNT_LOCKED',
        { lockUntil: user.lockUntil }
      );
    }

    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  // Prune expired refresh tokens and keep recent 5 sessions
  const activeTokens = (user.refreshTokens || [])
    .filter((t) => t.expiresAt > new Date())
    .slice(-4);

  activeTokens.push({
    tokenHash: sha256(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_EXPIRY_MS),
    userAgent: reqMeta.userAgent || ''
  });

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  user.refreshTokens = activeTokens;
  await user.save();

  const [merchant, customer] = await Promise.all([
    user.role === 'merchant' ? Merchant.findOne({ userId: user._id }) : null,
    user.role === 'customer' ? Customer.findOne({ userId: user._id }) : null
  ]);

  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'USER_LOGGED_IN',
    resourceType: 'User',
    resourceId: user._id,
    merchantId: merchant?._id || null,
    ipAddress: reqMeta.ipAddress,
    userAgent: reqMeta.userAgent,
    requestId: reqMeta.requestId
  });

  return { user: user.toJSON(), merchant, customer, accessToken, refreshToken };
}

export async function refreshAuthSession({ refreshToken, reqMeta = {} }) {
  if (!refreshToken) {
    throw new UnauthorizedError('Refresh token missing', 'REFRESH_TOKEN_MISSING');
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.jwtRefreshSecret);
  } catch {
    throw new UnauthorizedError('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = sha256(refreshToken);
  const user = await User.findById(decoded.sub).select('+refreshTokens');

  if (!user || user.status === 'suspended') {
    throw new UnauthorizedError('User session no longer valid', 'SESSION_INVALID');
  }

  const matchingToken = (user.refreshTokens || []).find(
    (t) => t.tokenHash === tokenHash && t.expiresAt > new Date()
  );

  if (!matchingToken) {
    // Possible token reuse: revoke all active sessions for safety
    user.refreshTokens = [];
    await user.save();
    throw new UnauthorizedError('Refresh token revoked or reused', 'TOKEN_REVOKED');
  }

  // Rotate refresh token
  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);

  user.refreshTokens = user.refreshTokens
    .filter((t) => t.tokenHash !== tokenHash && t.expiresAt > new Date())
    .slice(-4);
  user.refreshTokens.push({
    tokenHash: sha256(newRefreshToken),
    expiresAt: new Date(Date.now() + REFRESH_EXPIRY_MS),
    userAgent: reqMeta.userAgent || ''
  });
  await user.save();

  return {
    user: user.toJSON(),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken
  };
}

export async function logoutUser({ userId, refreshToken, reqMeta = {} }) {
  if (!userId && !refreshToken) return;

  if (refreshToken) {
    const tokenHash = sha256(refreshToken);
    await User.updateOne(
      { 'refreshTokens.tokenHash': tokenHash },
      { $pull: { refreshTokens: { tokenHash } } }
    );
  } else if (userId) {
    await User.updateOne({ _id: userId }, { $set: { refreshTokens: [] } });
  }

  if (userId) {
    await recordAuditLog({
      actorId: userId,
      action: 'USER_LOGGED_OUT',
      resourceType: 'User',
      resourceId: userId,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
      requestId: reqMeta.requestId
    });
  }
}

export async function requestPasswordReset({ email }) {
  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user) {
    // Do not leak whether email exists
    return { message: 'If an account matches this email, a password reset token has been generated.' };
  }

  const rawToken = generateRandomToken(24);
  user.resetPasswordTokenHash = sha256(rawToken);
  user.resetPasswordExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await user.save();

  return {
    message: 'If an account matches this email, a password reset token has been generated.',
    // Returned only in non-production environments for simulation convenience
    ...(env.isProd ? {} : { simulatedResetToken: rawToken })
  };
}

export async function resetPassword({ token, newPassword, reqMeta = {} }) {
  const tokenHash = sha256(token);
  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() }
  }).select('+resetPasswordTokenHash +resetPasswordExpiresAt +refreshTokens');

  if (!user) {
    throw new NotFoundError('Reset token is invalid or expired', 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpiresAt = null;
  user.refreshTokens = [];
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  await recordAuditLog({
    actorId: user._id,
    actorRole: user.role,
    action: 'PASSWORD_RESET',
    resourceType: 'User',
    resourceId: user._id,
    ipAddress: reqMeta.ipAddress,
    userAgent: reqMeta.userAgent,
    requestId: reqMeta.requestId
  });

  return { message: 'Password updated successfully' };
}
