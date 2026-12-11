import {
  loginUser,
  logoutUser,
  refreshAuthSession,
  registerUser,
  requestPasswordReset,
  resetPassword
} from '../services/authService.js';
import { Customer, Merchant, User } from '../models/index.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { env } from '../config/env.js';

const REFRESH_COOKIE_NAME = 'payshield_refresh_token';

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: `${env.apiPrefix}/auth`,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: `${env.apiPrefix}/auth`
  });
}

export async function register(req, res, next) {
  try {
    const result = await registerUser({ ...req.body, reqMeta: req.reqMeta });
    setRefreshCookie(res, result.refreshToken);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Account registered successfully',
      data: {
        user: result.user,
        merchant: result.merchant,
        customer: result.customer,
        accessToken: result.accessToken
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const result = await loginUser({ ...req.body, reqMeta: req.reqMeta });
    setRefreshCookie(res, result.refreshToken);
    return sendSuccess(res, {
      message: 'Logged in successfully',
      data: {
        user: result.user,
        merchant: result.merchant,
        customer: result.customer,
        accessToken: result.accessToken
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function refresh(req, res, next) {
  try {
    const token = req.cookies?.[REFRESH_COOKIE_NAME];
    const result = await refreshAuthSession({ refreshToken: token, reqMeta: req.reqMeta });
    setRefreshCookie(res, result.refreshToken);
    return sendSuccess(res, {
      message: 'Session refreshed',
      data: {
        user: result.user,
        accessToken: result.accessToken
      }
    });
  } catch (err) {
    clearRefreshCookie(res);
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    const token = req.cookies?.[REFRESH_COOKIE_NAME];
    await logoutUser({ userId: req.user?._id, refreshToken: token, reqMeta: req.reqMeta });
    clearRefreshCookie(res);
    return sendSuccess(res, { message: 'Logged out successfully' });
  } catch (err) {
    return next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const result = await requestPasswordReset(req.body);
    return sendSuccess(res, { message: result.message, data: result });
  } catch (err) {
    return next(err);
  }
}

export async function resetUserPassword(req, res, next) {
  try {
    const result = await resetPassword({ ...req.body, reqMeta: req.reqMeta });
    return sendSuccess(res, { message: result.message });
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    const [merchant, customer] = await Promise.all([
      user.role === 'merchant' ? Merchant.findOne({ userId: user._id }) : null,
      user.role === 'customer' ? Customer.findOne({ userId: user._id }) : null
    ]);
    return sendSuccess(res, {
      data: { user, merchant, customer }
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const { name, phone, billingAddress } = req.body;
    if (name) {
      await User.updateOne({ _id: req.user._id }, { $set: { name } });
    }
    if (req.user.role === 'customer' && (phone !== undefined || billingAddress)) {
      const updates = {};
      if (phone !== undefined) updates.phone = phone;
      if (billingAddress) updates.billingAddress = billingAddress;
      await Customer.updateOne({ userId: req.user._id }, { $set: updates });
    }
    const user = await User.findById(req.user._id);
    const customer = req.user.role === 'customer' ? await Customer.findOne({ userId: req.user._id }) : null;
    return sendSuccess(res, {
      message: 'Profile updated',
      data: { user, customer }
    });
  } catch (err) {
    return next(err);
  }
}
