import jwt from 'jsonwebtoken';
import { ApiKey, Customer, Merchant, User } from '../models/index.js';
import { env } from '../config/env.js';
import { sha256 } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export async function authenticateJwt(req, _res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing Bearer authorization token');
    }

    const token = header.slice(7).trim();
    if (token.startsWith('ps_')) {
      throw new UnauthorizedError('API keys must use x-api-key or API key endpoints');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtAccessSecret);
    } catch {
      throw new UnauthorizedError('Invalid or expired access token', 'TOKEN_EXPIRED_OR_INVALID');
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      throw new UnauthorizedError('User no longer exists');
    }
    if (user.status === 'suspended') {
      throw new ForbiddenError('Account has been suspended', 'ACCOUNT_SUSPENDED');
    }

    req.user = user;
    req.actor = {
      userId: user._id,
      role: user.role,
      actorType: 'USER'
    };

    if (user.role === 'merchant') {
      const merchant = await Merchant.findOne({ userId: user._id });
      if (merchant) {
        req.merchant = merchant;
        req.actor.merchantId = merchant._id;
      }
    } else if (user.role === 'customer') {
      const customer = await Customer.findOne({ userId: user._id });
      if (customer) {
        req.customer = customer;
        req.actor.customerId = customer._id;
      }
    }

    next();
  } catch (err) {
    next(err);
  }
}

export async function authenticateApiKey(req, _res, next) {
  try {
    const rawKey =
      req.headers['x-api-key'] ||
      (req.headers.authorization?.startsWith('Bearer ps_')
        ? req.headers.authorization.slice(7).trim()
        : null);

    if (!rawKey) {
      throw new UnauthorizedError('Missing merchant API key', 'API_KEY_MISSING');
    }

    const keyHash = sha256(rawKey);
    const apiKey = await ApiKey.findOne({ keyHash }).select('+keyHash');
    if (!apiKey || apiKey.status !== 'ACTIVE') {
      throw new UnauthorizedError('Invalid or revoked API key', 'INVALID_API_KEY');
    }
    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      throw new UnauthorizedError('API key has expired', 'EXPIRED_API_KEY');
    }

    const merchant = await Merchant.findById(apiKey.merchantId);
    if (!merchant || merchant.status !== 'active') {
      throw new ForbiddenError('Merchant account is suspended or unavailable');
    }

    ApiKey.updateOne({ _id: apiKey._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});

    req.apiKey = apiKey;
    req.merchant = merchant;
    req.actor = {
      userId: apiKey.createdBy,
      role: 'merchant',
      actorType: 'API_KEY',
      merchantId: merchant._id
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function authenticateJwtOrApiKey(req, res, next) {
  const hasApiKey =
    Boolean(req.headers['x-api-key']) ||
    Boolean(req.headers.authorization?.startsWith('Bearer ps_'));

  if (hasApiKey) {
    return authenticateApiKey(req, res, next);
  }
  return authenticateJwt(req, res, next);
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    const role = req.actor?.role;
    if (!role || !roles.includes(role)) {
      return next(
        new ForbiddenError(`Access restricted to role(s): ${roles.join(', ')}`, 'ROLE_FORBIDDEN')
      );
    }
    return next();
  };
}

export function requireApiScope(requiredScope) {
  return (req, _res, next) => {
    if (!req.apiKey) return next(); // JWT users authorized via role
    if (!req.apiKey.scopes.includes(requiredScope)) {
      return next(
        new ForbiddenError(`API key lacks required scope: ${requiredScope}`, 'INSUFFICIENT_SCOPE')
      );
    }
    return next();
  };
}
