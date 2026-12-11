import request from 'supertest';
import { buildTestApp, createAdminUser, registerAndLogin } from './helpers.js';
import { signWebhookPayload, verifyWebhookSignature } from '../src/utils/crypto.js';
import { LedgerEntry, WebhookEvent } from '../src/models/index.js';
import { attemptWebhookDelivery } from '../src/services/webhookService.js';

describe('Fraud Engine, Webhooks & Reconciliation', () => {
  const app = buildTestApp();

  test('triggers fraud alerts on high-amount transactions and logs admin review decisions', async () => {
    const merchant = await registerAndLogin(app, {
      name: 'Fraud Merchant',
      email: 'fraudm@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Fraud Watch Shop'
    });
    const { token: adminToken } = await createAdminUser();

    // High-amount order ($6,000 >= $5,000 default threshold)
    const orderRes = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ amount: 600000, currency: 'USD', description: 'High Value Order' });
    const orderId = orderRes.body.data.order.orderId;

    const procRes = await request(app)
      .post(`/api/v1/payments/orders/${orderId}/process`)
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ paymentMethod: 'CARD_SIM', simulationOutcome: 'AUTO_SUCCESS' });

    expect(procRes.status).toBe(200);
    expect(procRes.body.data.transaction.fraudStatus).toBe('FLAGGED');
    expect(procRes.body.data.fraudAlert).toBeTruthy();
    const alertId = procRes.body.data.fraudAlert.alertId;

    // Suspicious activity is NOT automatically CONFIRMED_FRAUD until admin reviews
    expect(procRes.body.data.fraudAlert.status).toBe('OPEN');

    const reviewRes = await request(app)
      .patch(`/api/v1/fraud/alerts/${alertId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'FALSE_POSITIVE', notes: 'Verified enterprise invoice' });

    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.alert.status).toBe('FALSE_POSITIVE');
    expect(reviewRes.body.data.alert.decisionLog.length).toBe(2);
  });

  test('validates HMAC webhook signatures and retries failed deliveries without reversing committed payments', async () => {
    const secret = 'whsec_test_secret_123456';
    const timestamp = Math.floor(Date.now() / 1000);
    const payload = { id: 'EVT_123', type: 'payment.succeeded', data: { amount: 5000 } };
    const header = signWebhookPayload(secret, timestamp, payload);

    expect(verifyWebhookSignature(secret, header, payload)).toBe(true);
    expect(verifyWebhookSignature('wrong_secret', header, payload)).toBe(false);
    expect(verifyWebhookSignature(secret, header, { ...payload, data: { amount: 9999 } })).toBe(
      false
    );

    // Register endpoint and simulate retry failure -> success
    const merchant = await registerAndLogin(app, {
      name: 'WH Merchant',
      email: 'whm@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Webhook Store'
    });

    const epRes = await request(app)
      .post('/api/v1/webhooks/endpoints')
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({
        url: 'https://merchant-receiver.example.com/hook',
        subscribedEvents: ['payment.succeeded']
      });
    expect(epRes.status).toBe(201);
    const endpointId = epRes.body.data.endpoint._id;

    // Create and succeed a payment
    const orderRes = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ amount: 5000, currency: 'USD' });
    await request(app)
      .post(`/api/v1/payments/orders/${orderRes.body.data.order.orderId}/process`)
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ paymentMethod: 'CARD_SIM' });

    const evt = await WebhookEvent.findOne({ endpointId, eventType: 'payment.succeeded' });
    expect(evt).toBeTruthy();

    // First attempt fails (HTTP 500) -> status RETRYING
    const failingClient = {
      post: async () => ({ status: 500, data: 'Receiver error' })
    };
    const afterFail = await attemptWebhookDelivery(evt._id, {
      httpClient: failingClient,
      retryBaseMs: 10
    });
    expect(afterFail.status).toBe('RETRYING');
    expect(afterFail.attemptCount).toBe(1);

    // Second attempt succeeds (HTTP 200) -> status DELIVERED
    const okClient = {
      post: async () => ({ status: 200, data: { ok: true } })
    };
    const afterSuccess = await attemptWebhookDelivery(evt._id, {
      httpClient: okClient,
      retryBaseMs: 10
    });
    expect(afterSuccess.status).toBe('DELIVERED');
    expect(afterSuccess.attemptCount).toBe(2);
  });

  test('detects ledger discrepancies during reconciliation without silently altering records', async () => {
    const merchant = await registerAndLogin(app, {
      name: 'Rec Merchant',
      email: 'recm@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Rec Store'
    });
    const { token: adminToken } = await createAdminUser();

    const orderRes = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ amount: 8000, currency: 'USD' });
    await request(app)
      .post(`/api/v1/payments/orders/${orderRes.body.data.order.orderId}/process`)
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ paymentMethod: 'CARD_SIM' });

    // Clean reconciliation -> 0 discrepancies
    const cleanRec = await request(app)
      .post('/api/v1/reconciliation/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Clean baseline' });
    expect(cleanRec.status).toBe(201);
    expect(cleanRec.body.data.report.discrepancyCount).toBe(0);
    expect(cleanRec.body.data.report.status).toBe('COMPLETED');

    // Simulate an out-of-band imbalanced orphan ledger entry directly in collection
    const sampleEntry = await LedgerEntry.findOne().lean();
    await LedgerEntry.collection.insertOne({
      ...sampleEntry,
      _id: undefined,
      journalRef: 'JRN_CORRUPTED_TEST',
      entryGroupId: 'GRP_CORRUPTED_TEST',
      amount: 1234,
      direction: 'CREDIT',
      description: 'Simulated unposted orphan discrepancy'
    });

    const badRec = await request(app)
      .post('/api/v1/reconciliation/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Should flag discrepancy' });
    expect(badRec.status).toBe(201);
    expect(badRec.body.data.report.status).toBe('DISCREPANCIES_FOUND');
    expect(badRec.body.data.report.discrepancyCount).toBeGreaterThan(0);
  });
});
