import request from 'supertest';
import { createApp } from '../src/app.js';
import { buildRateLimiter } from '../src/middleware/rateLimiter.js';
import { buildTestApp, registerAndLogin } from './helpers.js';

describe('API Key Security & Rate Limiting', () => {
  test('authenticates merchant via hashed API key, enforces scopes, and respects revocation', async () => {
    const app = buildTestApp();
    const merchant = await registerAndLogin(app, {
      name: 'API Key Merchant',
      email: 'apikey@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'API Key Corp'
    });

    const keyRes = await request(app)
      .post('/api/v1/merchants/me/api-keys')
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ name: 'ReadOnly Key', scopes: ['payments:read'] });
    expect(keyRes.status).toBe(201);
    const rawKey = keyRes.body.data.rawKey;
    const keyId = keyRes.body.data.apiKey._id;
    expect(rawKey).toMatch(/^ps_live_/);

    // Read allowed
    const listRes = await request(app)
      .get('/api/v1/payments/transactions')
      .set('x-api-key', rawKey);
    expect(listRes.status).toBe(200);

    // Write forbidden due to missing payments:write scope
    const writeRes = await request(app)
      .post('/api/v1/payments/orders')
      .set('x-api-key', rawKey)
      .send({ amount: 2500, currency: 'USD' });
    expect(writeRes.status).toBe(403);
    expect(writeRes.body.error.code).toBe('INSUFFICIENT_SCOPE');

    // Revoke key -> subsequent requests rejected with 401
    await request(app)
      .delete(`/api/v1/merchants/me/api-keys/${keyId}`)
      .set('Authorization', `Bearer ${merchant.token}`);

    const afterRevoke = await request(app)
      .get('/api/v1/payments/transactions')
      .set('x-api-key', rawKey);
    expect(afterRevoke.status).toBe(401);
  });

  test('enforces rate limiting with HTTP 429 when limit exceeded', async () => {
    const tightLimiter = buildRateLimiter({
      windowMs: 60000,
      max: 3,
      prefix: 'rl:test:'
    });
    const app = createApp({ apiLimiter: tightLimiter, authLimiter: null });

    for (let i = 0; i < 3; i += 1) {
      const ok = await request(app).get('/api/v1/health');
      expect(ok.status).toBe(200);
    }

    const blocked = await request(app).get('/api/v1/health');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });
});
