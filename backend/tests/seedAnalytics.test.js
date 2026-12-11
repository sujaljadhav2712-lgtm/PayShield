import request from 'supertest';
import { buildTestApp } from './helpers.js';
import { seedDatabase } from '../src/scripts/seed.js';

describe('Seed Script & Analytics Aggregations', () => {
  const app = buildTestApp();

  test('seeds realistic demo data and serves accurate database analytics', async () => {
    await seedDatabase({ disconnectAfter: false });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@payshield.dev',
      password: 'PayShield@123'
    });
    expect(loginRes.status).toBe(200);
    const adminToken = loginRes.body.data.accessToken;

    const analyticsRes = await request(app)
      .get('/api/v1/analytics?period=daily')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(analyticsRes.status).toBe(200);
    const ov = analyticsRes.body.data.overview;
    expect(ov.totalTransactions).toBe(5);
    expect(ov.successfulCount).toBe(4);
    expect(ov.failedCount).toBe(1);
    expect(ov.refundCount).toBe(1);
    expect(ov.totalRefundedAmount).toBe(5000);
    expect(ov.fraudAlertsTotal).toBe(1);

    const reconRes = await request(app)
      .get('/api/v1/reconciliation/reports')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reconRes.status).toBe(200);
    expect(reconRes.body.data.reports[0].discrepancyCount).toBe(0);
  });
});
