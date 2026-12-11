import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import {
  ApiKey,
  AuditLog,
  Customer,
  FraudAlert,
  Merchant,
  PaymentOrder,
  Refund,
  Transaction,
  User,
  WebhookEndpoint
} from '../models/index.js';
import { generatePrefixedId, generateRandomToken, sha256 } from '../utils/crypto.js';
import { ensureDefaultFraudRules } from '../services/fraudService.js';
import {
  ensureCustomerWalletAccount,
  ensureMerchantAccount,
  postPaymentCaptureJournal,
  postRefundJournal,
  postWalletTopupJournal
} from '../services/ledgerService.js';
import { createWebhookEndpoint } from '../services/webhookService.js';
import { runReconciliation } from '../services/reconciliationService.js';

export async function seedDatabase({ disconnectAfter = false } = {}) {
  const existingAdmin = await User.findOne({ email: 'admin@payshield.dev' });
  if (existingAdmin) {
    logger.info('Seed data already exists; skipping duplicate seed');
    return;
  }

  await ensureDefaultFraudRules();
  const passwordHash = await bcrypt.hash('PayShield@123', 12);

  // 1. Admin User
  const adminUser = await User.create({
    name: 'Elena Vance (Admin)',
    email: 'admin@payshield.dev',
    passwordHash,
    role: 'admin',
    status: 'active'
  });

  // 2. Merchant Users & Merchants
  const merchant1User = await User.create({
    name: 'Marcus Sterling',
    email: 'merchant@payshield.dev',
    passwordHash,
    role: 'merchant',
    status: 'active'
  });

  const merchant2User = await User.create({
    name: 'Aria Chen',
    email: 'cloudcart@payshield.dev',
    passwordHash,
    role: 'merchant',
    status: 'active'
  });

  const merchant1 = await Merchant.create({
    userId: merchant1User._id,
    merchantCode: 'MER_NOVATECH01',
    businessName: 'NovaTech Cloud Services',
    legalName: 'NovaTech Cloud Inc.',
    businessType: 'saas',
    website: 'https://novatech.example.com',
    supportEmail: 'billing@novatech.example.com',
    onboardingStatus: 'verified',
    status: 'active',
    perTransactionLimit: 2000000,
    dailyLimit: 20000000,
    feeBps: 200,
    isSeededDemo: true
  });

  const merchant2 = await Merchant.create({
    userId: merchant2User._id,
    merchantCode: 'MER_CLOUDCART02',
    businessName: 'CloudCart Commerce',
    legalName: 'CloudCart Retail LLC',
    businessType: 'ecommerce',
    website: 'https://cloudcart.example.com',
    supportEmail: 'support@cloudcart.example.com',
    onboardingStatus: 'verified',
    status: 'active',
    perTransactionLimit: 1500000,
    dailyLimit: 15000000,
    feeBps: 250,
    isSeededDemo: true
  });

  await ensureMerchantAccount(merchant1._id, merchant1.businessName, 'USD');
  await ensureMerchantAccount(merchant2._id, merchant2.businessName, 'USD');

  // 3. Customer Users & Wallets
  const customer1User = await User.create({
    name: 'Liam Carter',
    email: 'customer@payshield.dev',
    passwordHash,
    role: 'customer',
    status: 'active'
  });

  const customer2User = await User.create({
    name: 'Priya Nair',
    email: 'priya@payshield.dev',
    passwordHash,
    role: 'customer',
    status: 'active'
  });

  const customer1 = await Customer.create({
    userId: customer1User._id,
    customerCode: 'CUS_LIAM001',
    phone: '+1-415-555-0142',
    kycStatus: 'verified',
    billingAddress: {
      line1: '500 Howard St',
      city: 'San Francisco',
      country: 'US',
      postalCode: '94105'
    },
    isSeededDemo: true
  });

  const customer2 = await Customer.create({
    userId: customer2User._id,
    customerCode: 'CUS_PRIYA002',
    phone: '+1-212-555-0198',
    kycStatus: 'verified',
    isSeededDemo: true
  });

  await ensureCustomerWalletAccount(customer1._id, 'USD');
  await ensureCustomerWalletAccount(customer2._id, 'USD');
  await postWalletTopupJournal({
    customerId: customer1._id,
    amount: 500000, // $5,000.00
    currency: 'USD',
    description: 'Seeded simulated customer wallet balance'
  });
  await postWalletTopupJournal({
    customerId: customer2._id,
    amount: 350000, // $3,500.00
    currency: 'USD',
    description: 'Seeded simulated customer wallet balance'
  });

  // 4. API Keys & Webhook Endpoints
  const demoRawKey = `ps_live_demo_${generateRandomToken(16)}`;
  await ApiKey.create({
    merchantId: merchant1._id,
    name: 'NovaTech Production Simulation Key',
    keyPrefix: demoRawKey.slice(0, 16),
    keyHash: sha256(demoRawKey),
    scopes: ['payments:read', 'payments:write', 'refunds:write', 'webhooks:read'],
    status: 'ACTIVE',
    createdBy: merchant1User._id
  });

  const existingEndpoints = await WebhookEndpoint.countDocuments({ merchantId: merchant1._id });
  if (existingEndpoints === 0) {
    await createWebhookEndpoint({
      merchantId: merchant1._id,
      url: 'https://httpbin.org/post',
      description: 'Demo Merchant Webhook Receiver',
      subscribedEvents: [
        'payment.succeeded',
        'payment.failed',
        'refund.succeeded',
        'fraud.flagged'
      ]
    });
  }

  // 5. Realistic Seeded PaymentOrders, Transactions, LedgerEntries, Refunds & FraudAlerts
  const scenarios = [
    {
      merchant: merchant1,
      customer: customer1,
      customerUser: customer1User,
      amount: 24900,
      description: 'Enterprise SaaS Annual Seat',
      method: 'CARD_SIM',
      outcome: 'AUTO_SUCCESS',
      daysAgo: 5
    },
    {
      merchant: merchant1,
      customer: customer2,
      customerUser: customer2User,
      amount: 8900,
      description: 'Cloud Compute Add-on Pack',
      method: 'WALLET_SIM',
      outcome: 'AUTO_SUCCESS',
      daysAgo: 4
    },
    {
      merchant: merchant2,
      customer: customer1,
      customerUser: customer1User,
      amount: 15900,
      description: 'Mechanical Workstation Bundle',
      method: 'UPI_SIM',
      outcome: 'AUTO_SUCCESS',
      daysAgo: 3,
      partialRefund: 5000
    },
    {
      merchant: merchant2,
      customer: customer2,
      customerUser: customer2User,
      amount: 42000,
      description: 'Studio Monitor Pair',
      method: 'CARD_SIM',
      outcome: 'INSUFFICIENT_FUNDS',
      daysAgo: 2
    },
    {
      merchant: merchant1,
      customer: customer1,
      customerUser: customer1User,
      amount: 650000, // $6,500 triggers HIGH_AMOUNT fraud alert
      description: 'Bulk Dedicated Cluster Reservation',
      method: 'BANK_SIM',
      outcome: 'AUTO_SUCCESS',
      daysAgo: 1,
      flagFraud: true
    }
  ];

  for (const s of scenarios) {
    const createdAt = new Date(Date.now() - s.daysAgo * 24 * 60 * 60 * 1000);
    const isFail = s.outcome !== 'AUTO_SUCCESS';
    const order = await PaymentOrder.create({
      orderId: generatePrefixedId('ORD'),
      merchantId: s.merchant._id,
      customerId: s.customer._id,
      customerUserId: s.customerUser._id,
      amount: s.amount,
      currency: 'USD',
      description: s.description,
      status: isFail ? 'FAILED' : 'SUCCESS',
      receiptNumber: isFail ? null : generatePrefixedId('RCPT'),
      failureReason: isFail ? 'Simulated insufficient funds decline' : null,
      statusHistory: [
        { status: 'CREATED', reason: 'Seeded demo order', changedAt: createdAt },
        {
          status: isFail ? 'FAILED' : 'SUCCESS',
          reason: isFail ? 'Simulated decline' : 'Captured',
          changedAt: createdAt
        }
      ],
      isSeededDemo: true,
      createdAt,
      updatedAt: createdAt
    });

    const feeAmount = isFail ? 0 : Math.round((s.amount * s.merchant.feeBps) / 10000);
    const txn = await Transaction.create({
      transactionId: generatePrefixedId('TXN'),
      paymentOrderId: order._id,
      merchantId: s.merchant._id,
      customerId: s.customer._id,
      type: 'PAYMENT',
      status: isFail ? 'FAILED' : 'SUCCESS',
      amount: s.amount,
      feeAmount,
      netMerchantAmount: isFail ? 0 : s.amount - feeAmount,
      currency: 'USD',
      paymentMethod: s.method,
      cardLast4: '4242',
      simulationOutcome: s.outcome,
      failureReason: isFail ? 'Simulated insufficient funds decline' : null,
      riskScore: s.flagFraud ? 55 : 10,
      riskLevel: s.flagFraud ? 'MEDIUM' : 'LOW',
      fraudStatus: s.flagFraud ? 'FLAGGED' : 'CLEAN',
      processedAt: createdAt,
      isSeededDemo: true,
      createdAt,
      updatedAt: createdAt
    });

    if (!isFail) {
      const journal = await postPaymentCaptureJournal({
        merchant: s.merchant,
        customerId: s.customer._id,
        paymentMethod: s.method,
        paymentOrderId: order._id,
        transactionId: txn._id,
        amount: s.amount,
        feeAmount,
        currency: 'USD'
      });
      txn.journalRef = journal.journalRef;
      await txn.save();

      if (s.partialRefund) {
        const feeRev = Math.floor((s.partialRefund * feeAmount) / s.amount);
        const refund = await Refund.create({
          refundId: generatePrefixedId('REF'),
          paymentOrderId: order._id,
          transactionId: txn._id,
          merchantId: s.merchant._id,
          requestedBy: s.merchant.userId,
          amount: s.partialRefund,
          currency: 'USD',
          refundType: 'PARTIAL',
          reason: 'Seeded partial refund demo',
          status: 'SUCCESS',
          processedAt: createdAt
        });
        const rJournal = await postRefundJournal({
          merchant: s.merchant,
          customerId: s.customer._id,
          paymentMethod: s.method,
          paymentOrderId: order._id,
          transactionId: txn._id,
          refundId: refund._id,
          refundAmount: s.partialRefund,
          feeReversal: feeRev,
          currency: 'USD'
        });
        refund.journalRef = rJournal.journalRef;
        await refund.save();

        await Transaction.create({
          transactionId: generatePrefixedId('TXN'),
          paymentOrderId: order._id,
          merchantId: s.merchant._id,
          customerId: s.customer._id,
          type: 'REFUND',
          status: 'REFUNDED',
          amount: s.partialRefund,
          feeAmount: feeRev,
          netMerchantAmount: s.partialRefund - feeRev,
          currency: 'USD',
          paymentMethod: s.method,
          cardLast4: '4242',
          journalRef: rJournal.journalRef,
          processedAt: createdAt,
          isSeededDemo: true,
          createdAt,
          updatedAt: createdAt
        });

        order.refundedAmount = s.partialRefund;
        order.refundStatus = 'PARTIAL';
        await order.save();
      }
    }

    if (s.flagFraud) {
      await FraudAlert.create({
        alertId: generatePrefixedId('FRD'),
        transactionId: txn._id,
        paymentOrderId: order._id,
        merchantId: s.merchant._id,
        customerId: s.customer._id,
        riskScore: 55,
        riskLevel: 'MEDIUM',
        triggeredRules: [
          {
            ruleCode: 'HIGH_AMOUNT',
            ruleName: 'Unusually Large Payment Amount',
            score: 35,
            details: 'Amount exceeded $5,000.00 threshold'
          },
          {
            ruleCode: 'VELOCITY_BURST',
            ruleName: 'High Transaction Velocity',
            score: 20,
            details: 'Seeded suspicious pattern for admin review'
          }
        ],
        status: 'OPEN',
        decisionLog: [
          {
            action: 'OPENED',
            role: 'system',
            notes: 'Seeded suspicious activity alert awaiting admin review',
            decidedAt: createdAt
          }
        ]
      });
    }
  }

  // Run initial reconciliation report
  await runReconciliation({
    runByUserId: adminUser._id,
    notes: 'Initial seeded reconciliation baseline'
  });

  await AuditLog.create({
    actorId: adminUser._id,
    actorRole: 'admin',
    actorType: 'SYSTEM',
    action: 'DATABASE_SEEDED',
    resourceType: 'System',
    details: { merchants: 2, customers: 2, sampleOrders: scenarios.length }
  });

  logger.info('PayShield demo database seeded successfully', {
    adminEmail: 'admin@payshield.dev',
    merchantEmail: 'merchant@payshield.dev',
    customerEmail: 'customer@payshield.dev'
  });

  if (disconnectAfter) {
    await disconnectDatabase();
  }
}

if (process.argv[1]?.endsWith('seed.js')) {
  connectDatabase(env.mongodbUri)
    .then(() => seedDatabase({ disconnectAfter: true }))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
