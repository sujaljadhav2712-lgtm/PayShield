import request from 'supertest';
import { buildTestApp, registerAndLogin } from './helpers.js';
import { LedgerAccount, LedgerEntry, PaymentOrder } from '../src/models/index.js';
import { computeAccountBalance, postJournal } from '../src/services/ledgerService.js';

describe('Payments, Idempotency, Double-Entry Ledger & Refunds', () => {
  const app = buildTestApp();

  test('processes successful payment, balances double-entry ledger, and enforces entry immutability', async () => {
    const merchant = await registerAndLogin(app, {
      name: 'Nova Merchant',
      email: 'nova@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Nova Goods'
    });
    const customer = await registerAndLogin(app, {
      name: 'Bob Buyer',
      email: 'bob@example.com',
      password: 'Password@123',
      role: 'customer'
    });

    const createRes = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .set('Idempotency-Key', 'idem-order-001')
      .send({
        merchantId: merchant.merchant._id,
        amount: 10000, // $100.00
        currency: 'USD',
        description: 'Pro Plan'
      });

    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.order.orderId;
    expect(createRes.body.data.order.status).toBe('CREATED');

    const processRes = await request(app)
      .post(`/api/v1/payments/orders/${orderId}/process`)
      .set('Authorization', `Bearer ${customer.token}`)
      .set('Idempotency-Key', 'idem-pay-001')
      .send({
        paymentMethod: 'CARD_SIM',
        cardLast4: '4242',
        simulationOutcome: 'AUTO_SUCCESS'
      });

    expect(processRes.status).toBe(200);
    expect(processRes.body.data.order.status).toBe('SUCCESS');
    expect(processRes.body.data.transaction.feeAmount).toBe(200); // 2%
    expect(processRes.body.data.transaction.netMerchantAmount).toBe(9800);
    const journalRef = processRes.body.data.journalRef;
    expect(journalRef).toMatch(/^JRN_/);

    // Verify Double-Entry Invariant: Total Debits === Total Credits
    const entries = await LedgerEntry.find({ journalRef }).lean();
    expect(entries.length).toBe(3);
    const debits = entries.filter((e) => e.direction === 'DEBIT').reduce((a, b) => a + b.amount, 0);
    const credits = entries.filter((e) => e.direction === 'CREDIT').reduce((a, b) => a + b.amount, 0);
    expect(debits).toBe(10000);
    expect(credits).toBe(10000);

    // Verify LedgerAccount computed balance matches
    const merchantAcct = await LedgerAccount.findOne({
      ownerType: 'MERCHANT',
      ownerId: merchant.merchant._id
    });
    const computed = await computeAccountBalance(merchantAcct._id, merchantAcct.type);
    expect(computed).toBe(9800);

    // Verify LedgerEntry immutability
    await expect(
      LedgerEntry.updateOne({ _id: entries[0]._id }, { $set: { amount: 999999 } })
    ).rejects.toThrow(/immutable/i);

    // Verify invalid state transition (cannot cancel or re-process a SUCCESS order)
    const cancelRes = await request(app)
      .post(`/api/v1/payments/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ reason: 'Too late' });
    expect(cancelRes.status).toBe(409);
    expect(cancelRes.body.error.code).toBe('INVALID_STATE_TRANSITION');
  });

  test('handles failed payment flow without posting capture ledger entries', async () => {
    const merchant = await registerAndLogin(app, {
      name: 'Fail Merchant',
      email: 'failm@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Fail Shop'
    });

    const createRes = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ amount: 5000, currency: 'USD', description: 'Decline test' });
    const orderId = createRes.body.data.order.orderId;

    const failRes = await request(app)
      .post(`/api/v1/payments/orders/${orderId}/process`)
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({
        paymentMethod: 'CARD_SIM',
        simulationOutcome: 'INSUFFICIENT_FUNDS'
      });

    expect(failRes.status).toBe(200);
    expect(failRes.body.data.order.status).toBe('FAILED');
    expect(failRes.body.data.journalRef).toBeNull();
    const entryCount = await LedgerEntry.countDocuments();
    expect(entryCount).toBe(0);
  });

  test('enforces idempotency replay, rejects payload mismatch, and guards concurrent requests', async () => {
    const merchant = await registerAndLogin(app, {
      name: 'Idem Merchant',
      email: 'idem@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Idem Corp'
    });

    const payload = {
      amount: 7500,
      currency: 'USD',
      description: 'Idempotent Order'
    };

    const first = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${merchant.token}`)
      .set('Idempotency-Key', 'idem-unique-123')
      .send(payload);
    expect(first.status).toBe(201);

    // Legitimate duplicate replay
    const replay = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${merchant.token}`)
      .set('Idempotency-Key', 'idem-unique-123')
      .send(payload);
    expect(replay.status).toBe(201);
    expect(replay.headers['x-idempotent-replay']).toBe('true');
    expect(replay.body.data.order.orderId).toBe(first.body.data.order.orderId);

    // Same key with different payload -> 409 conflict
    const mismatch = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${merchant.token}`)
      .set('Idempotency-Key', 'idem-unique-123')
      .send({ ...payload, amount: 9999 });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe('IDEMPOTENCY_PAYLOAD_MISMATCH');

    // Concurrent requests with the same key must create only 1 PaymentOrder
    const concurrentResponses = await Promise.all(
      [1, 2, 3, 4].map(() =>
        request(app)
          .post('/api/v1/payments/orders')
          .set('Authorization', `Bearer ${merchant.token}`)
          .set('Idempotency-Key', 'idem-concurrent-burst')
          .send({ amount: 4000, currency: 'USD', description: 'Concurrent Burst' })
      )
    );

    const createdCount = await PaymentOrder.countDocuments({ description: 'Concurrent Burst' });
    expect(createdCount).toBe(1);
    const successOrConflict = concurrentResponses.every((r) => [201, 409].includes(r.status));
    expect(successOrConflict).toBe(true);
  });

  test('rejects unbalanced ledger journals and prevents negative balances on restricted accounts', async () => {
    const customer = await registerAndLogin(app, {
      name: 'Wallet User',
      email: 'wallet@example.com',
      password: 'Password@123',
      role: 'customer'
    });
    const merchant = await registerAndLogin(app, {
      name: 'Wallet Merchant',
      email: 'wm@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Wallet Shop'
    });

    const walletAcct = await LedgerAccount.findOne({
      ownerType: 'CUSTOMER',
      ownerId: customer.customer._id
    });
    const merchantAcct = await LedgerAccount.findOne({
      ownerType: 'MERCHANT',
      ownerId: merchant.merchant._id
    });

    // Imbalanced journal must throw LedgerImbalanceError
    await expect(
      postJournal({
        entries: [
          {
            account: walletAcct,
            direction: 'DEBIT',
            amount: 500,
            currency: 'USD',
            entryType: 'ADJUSTMENT',
            description: 'Bad debit'
          },
          {
            account: merchantAcct,
            direction: 'CREDIT',
            amount: 400,
            currency: 'USD',
            entryType: 'ADJUSTMENT',
            description: 'Bad credit'
          }
        ]
      })
    ).rejects.toThrow(/imbalance/i);

    // Customer starts with 100000 ($1,000) in simulated wallet; spending $2,000 via WALLET_SIM must fail
    const bigOrder = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ merchantId: merchant.merchant._id, amount: 200000, currency: 'USD' });
    const payBig = await request(app)
      .post(`/api/v1/payments/orders/${bigOrder.body.data.order.orderId}/process`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ paymentMethod: 'WALLET_SIM' });

    expect(payBig.status).toBe(409);
    expect(payBig.body.error.code).toBe('INSUFFICIENT_LEDGER_BALANCE');
  });

  test('supports partial and full refunds, enforces refund limits, and reverses ledger cleanly', async () => {
    const merchant = await registerAndLogin(app, {
      name: 'Refund Merchant',
      email: 'refm@example.com',
      password: 'Password@123',
      role: 'merchant',
      businessName: 'Refund Store'
    });

    const orderRes = await request(app)
      .post('/api/v1/payments/orders')
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ amount: 10000, currency: 'USD', description: 'Refundable Item' });
    const orderId = orderRes.body.data.order.orderId;

    await request(app)
      .post(`/api/v1/payments/orders/${orderId}/process`)
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ paymentMethod: 'CARD_SIM', simulationOutcome: 'AUTO_SUCCESS' });

    // Partial refund of 4000
    const partialRes = await request(app)
      .post(`/api/v1/refunds/${orderId}`)
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ amount: 4000, reason: 'Partial return' });
    expect(partialRes.status).toBe(201);
    expect(partialRes.body.data.refund.refundType).toBe('PARTIAL');
    expect(partialRes.body.data.order.status).toBe('SUCCESS');
    expect(partialRes.body.data.order.refundedAmount).toBe(4000);

    // Attempt refund exceeding remaining 6000 -> 400
    const overRes = await request(app)
      .post(`/api/v1/refunds/${orderId}`)
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ amount: 7000, reason: 'Over-refund attempt' });
    expect(overRes.status).toBe(400);
    expect(overRes.body.error.code).toBe('REFUND_EXCEEDS_PAYMENT');

    // Remaining 6000 full completion
    const finalRes = await request(app)
      .post(`/api/v1/refunds/${orderId}`)
      .set('Authorization', `Bearer ${merchant.token}`)
      .send({ amount: 6000, reason: 'Remaining balance refund' });
    expect(finalRes.status).toBe(201);
    expect(finalRes.body.data.order.status).toBe('REFUNDED');
    expect(finalRes.body.data.order.refundedAmount).toBe(10000);

    // Merchant payable balance should be net 0 after full refund
    const merchantAcct = await LedgerAccount.findOne({
      ownerType: 'MERCHANT',
      ownerId: merchant.merchant._id
    });
    const finalBalance = await computeAccountBalance(merchantAcct._id, merchantAcct.type);
    expect(finalBalance).toBe(0);
  });
});
