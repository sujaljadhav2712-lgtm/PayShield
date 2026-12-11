import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/index.js';
import { signAccessToken } from '../src/services/authService.js';

export function buildTestApp(options = {}) {
  return createApp({
    apiLimiter: null,
    authLimiter: null,
    ...options
  });
}

export async function registerAndLogin(app, payload) {
  const res = await request(app).post('/api/v1/auth/register').send(payload);
  return {
    res,
    token: res.body?.data?.accessToken,
    user: res.body?.data?.user,
    merchant: res.body?.data?.merchant,
    customer: res.body?.data?.customer
  };
}

export async function createAdminUser(email = 'admin-test@payshield.dev') {
  const passwordHash = await bcrypt.hash('AdminPass@123', 10);
  const admin = await User.create({
    name: 'Test Admin',
    email,
    passwordHash,
    role: 'admin',
    status: 'active'
  });
  const token = signAccessToken(admin);
  return { admin, token };
}
