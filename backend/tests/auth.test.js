import request from 'supertest';
import { buildTestApp, createAdminUser, registerAndLogin } from './helpers.js';

describe('Authentication, Authorization & Account Security', () => {
  const app = buildTestApp();

  test('registers customer and merchant, logs in, refreshes cookie session, and logs out', async () => {
    const cust = await registerAndLogin(app, {
      name: 'Alice Buyer',
      email: 'alice@example.com',
      password: 'Password@123',
      role: 'customer'
    });
    expect(cust.res.status).toBe(201);
    expect(cust.token).toBeTruthy();
    expect(cust.user.role).toBe('customer');
    expect(cust.user.passwordHash).toBeUndefined();

    // Login via agent to retain httpOnly refresh cookie
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: 'alice@example.com',
      password: 'Password@123'
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers['set-cookie']?.[0]).toMatch(/HttpOnly/i);

    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();

    // Logout invalidates refresh token
    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);

    const postLogoutRefresh = await agent.post('/api/v1/auth/refresh');
    expect(postLogoutRefresh.status).toBe(401);
  });

  test('locks account after 5 failed login attempts and supports password reset', async () => {
    await registerAndLogin(app, {
      name: 'Lock Target',
      email: 'lock@example.com',
      password: 'CorrectPass@123',
      role: 'customer'
    });

    for (let i = 0; i < 4; i += 1) {
      const failRes = await request(app).post('/api/v1/auth/login').send({
        email: 'lock@example.com',
        password: 'WrongPassword!'
      });
      expect(failRes.status).toBe(401);
    }

    const lockRes = await request(app).post('/api/v1/auth/login').send({
      email: 'lock@example.com',
      password: 'WrongPassword!'
    });
    expect(lockRes.status).toBe(423);
    expect(lockRes.body.error.code).toBe('ACCOUNT_LOCKED');

    // Forgot & reset password unlocks account
    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'lock@example.com' });
    expect(forgotRes.status).toBe(200);
    const resetToken = forgotRes.body.data.simulatedResetToken;
    expect(resetToken).toBeTruthy();

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      newPassword: 'NewSecurePass@456'
    });
    expect(resetRes.status).toBe(200);

    const okLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'lock@example.com',
      password: 'NewSecurePass@456'
    });
    expect(okLogin.status).toBe(200);
  });

  test('enforces backend RBAC and merchant data isolation', async () => {
    const m1 = await registerAndLogin(app, {
      name: 'Merchant One',
      email: 'm1@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Merchant One LLC'
    });
    const m2 = await registerAndLogin(app, {
      name: 'Merchant Two',
      email: 'm2@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Merchant Two LLC'
    });
    const cust = await registerAndLogin(app, {
      name: 'Customer One',
      email: 'c1@example.com',
      password: 'Password@123',
      role: 'customer'
    });
    const { token: adminToken } = await createAdminUser();

    // Customer cannot access admin routes or merchant API keys
    const adminCheck = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(adminCheck.status).toBe(403);

    const keyCheck = await request(app)
      .get('/api/v1/merchants/me/api-keys')
      .set('Authorization', `Bearer ${cust.token}`);
    expect(keyCheck.status).toBe(403);

    // Merchant 1 creates a payment order
    const orderRes = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${m1.token}`)
      .send({ amount: 5000, currency: 'USD', description: 'M1 Order' });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.order.orderId;

    // Merchant 2 cannot process or view Merchant 1's order
    const m2Process = await request(app)
      .post(`/api/v1/payments/orders/${orderId}/process`)
      .set('Authorization', `Bearer ${m2.token}`)
      .send({ paymentMethod: 'CARD_SIM' });
    expect(m2Process.status).toBe(403);

    const m2View = await request(app)
      .get(`/api/v1/payments/transactions/${orderId}`)
      .set('Authorization', `Bearer ${m2.token}`);
    expect(m2View.status).toBe(403);

    // Admin can inspect all merchants and suspend/reactivate
    const adminMerchants = await request(app)
      .get('/api/v1/admin/merchants')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminMerchants.status).toBe(200);
    expect(adminMerchants.body.data.merchants.length).toBe(2);
  });
});
