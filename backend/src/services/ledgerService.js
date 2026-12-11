import mongoose from 'mongoose';
import { LedgerAccount, LedgerEntry, Merchant, Customer } from '../models/index.js';
import { generatePrefixedId } from '../utils/crypto.js';
import {
  BadRequestError,
  InsufficientLedgerBalanceError,
  LedgerImbalanceError
} from '../utils/errors.js';

const DEBIT_NORMAL_TYPES = new Set(['ASSET', 'EXPENSE']);

export function computeBalanceFromSums(accountType, debitTotal, creditTotal) {
  return DEBIT_NORMAL_TYPES.has(accountType)
    ? debitTotal - creditTotal
    : creditTotal - debitTotal;
}

export async function computeAccountBalance(accountId, accountType, session = null) {
  const objectId = new mongoose.Types.ObjectId(accountId);
  const pipeline = [
    { $match: { accountId: objectId } },
    {
      $group: {
        _id: '$direction',
        total: { $sum: '$amount' }
      }
    }
  ];

  const agg = LedgerEntry.aggregate(pipeline);
  if (session) agg.session(session);
  const rows = await agg;

  let debitTotal = 0;
  let creditTotal = 0;
  for (const row of rows) {
    if (row._id === 'DEBIT') debitTotal = row.total;
    if (row._id === 'CREDIT') creditTotal = row.total;
  }

  return computeBalanceFromSums(accountType, debitTotal, creditTotal);
}

async function upsertAccount(filter, defaults, session = null) {
  const existing = await LedgerAccount.findOne(filter).session(session);
  if (existing) return existing;

  const created = await LedgerAccount.create([{ ...filter, ...defaults }], { session });
  return created[0];
}

export async function ensurePlatformAccounts(currency = 'USD', session = null) {
  const curr = currency.toUpperCase();
  const clearing = await upsertAccount(
    { accountCode: `PLATFORM_CLEARING_${curr}` },
    {
      name: `Platform Clearing (${curr})`,
      type: 'ASSET',
      ownerType: 'CLEARING',
      currency: curr,
      allowNegative: true
    },
    session
  );

  const feeRevenue = await upsertAccount(
    { accountCode: `PLATFORM_FEE_REVENUE_${curr}` },
    {
      name: `Platform Fee Revenue (${curr})`,
      type: 'REVENUE',
      ownerType: 'PLATFORM',
      currency: curr,
      allowNegative: false
    },
    session
  );

  return { clearing, feeRevenue };
}

export async function ensureMerchantAccount(merchantId, businessName = 'Merchant', currency = 'USD', session = null) {
  const curr = currency.toUpperCase();
  const shortId = String(merchantId).slice(-8).toUpperCase();
  const account = await upsertAccount(
    { accountCode: `MERCHANT_PAYABLE_${shortId}_${curr}` },
    {
      name: `${businessName} Payable (${curr})`,
      type: 'LIABILITY',
      ownerType: 'MERCHANT',
      ownerId: merchantId,
      currency: curr,
      allowNegative: false
    },
    session
  );

  await Merchant.updateOne(
    { _id: merchantId, defaultAccountId: null },
    { $set: { defaultAccountId: account._id } },
    { session }
  );

  return account;
}

export async function ensureCustomerWalletAccount(customerId, currency = 'USD', session = null) {
  const curr = currency.toUpperCase();
  const shortId = String(customerId).slice(-8).toUpperCase();
  const account = await upsertAccount(
    { accountCode: `CUSTOMER_WALLET_${shortId}_${curr}` },
    {
      name: `Customer Wallet (${curr})`,
      type: 'LIABILITY',
      ownerType: 'CUSTOMER',
      ownerId: customerId,
      currency: curr,
      allowNegative: false
    },
    session
  );

  await Customer.updateOne(
    { _id: customerId, walletAccountId: null },
    { $set: { walletAccountId: account._id } },
    { session }
  );

  return account;
}

/**
 * Atomically validates and posts a balanced double-entry journal.
 * Guarantees:
 *   1. At least 2 entries
 *   2. Positive integer minor-unit amounts
 *   3. Single currency per journal
 *   4. Total Debits === Total Credits
 *   5. No negative balances on accounts with allowNegative === false
 */
export async function postJournal({
  entries,
  paymentOrderId = null,
  transactionId = null,
  refundId = null,
  session
}) {
  if (!Array.isArray(entries) || entries.length < 2) {
    throw new BadRequestError('A financial journal requires at least two ledger entries');
  }

  let totalDebits = 0;
  let totalCredits = 0;
  const currency = entries[0].currency?.toUpperCase() || 'USD';

  for (const entry of entries) {
    if (!Number.isInteger(entry.amount) || entry.amount <= 0) {
      throw new BadRequestError('Every ledger entry must have a positive integer amount');
    }
    if ((entry.currency?.toUpperCase() || 'USD') !== currency) {
      throw new BadRequestError('Mixed currencies are not allowed in a single journal');
    }
    if (entry.direction === 'DEBIT') {
      totalDebits += entry.amount;
    } else if (entry.direction === 'CREDIT') {
      totalCredits += entry.amount;
    } else {
      throw new BadRequestError(`Invalid ledger direction: ${entry.direction}`);
    }
  }

  if (totalDebits !== totalCredits) {
    throw new LedgerImbalanceError(totalDebits, totalCredits);
  }

  // Group net balance deltas by accountId to check non-negative invariants
  const deltasByAccount = new Map();
  for (const entry of entries) {
    const key = String(entry.account._id);
    if (!deltasByAccount.has(key)) {
      deltasByAccount.set(key, { account: entry.account, delta: 0 });
    }
    const item = deltasByAccount.get(key);
    const isDebitNormal = DEBIT_NORMAL_TYPES.has(entry.account.type);
    const signed =
      entry.direction === 'DEBIT'
        ? isDebitNormal
          ? entry.amount
          : -entry.amount
        : isDebitNormal
          ? -entry.amount
          : entry.amount;
    item.delta += signed;
  }

  const updatedBalances = new Map();
  for (const [accountId, { account, delta }] of deltasByAccount.entries()) {
    const currentBalance = await computeAccountBalance(accountId, account.type, session);
    const nextBalance = currentBalance + delta;
    if (!account.allowNegative && nextBalance < 0) {
      throw new InsufficientLedgerBalanceError(
        account.accountCode,
        currentBalance,
        Math.abs(delta)
      );
    }
    updatedBalances.set(accountId, nextBalance);
  }

  const journalRef = generatePrefixedId('JRN');
  const entryGroupId = generatePrefixedId('GRP');
  const postedAt = new Date();

  const docs = entries.map((entry) => ({
    journalRef,
    entryGroupId,
    accountId: entry.account._id,
    accountCode: entry.account.accountCode,
    paymentOrderId,
    transactionId,
    refundId,
    direction: entry.direction,
    amount: entry.amount,
    currency,
    entryType: entry.entryType,
    description: entry.description,
    immutable: true,
    postedAt
  }));

  const inserted = await LedgerEntry.insertMany(docs, { session, ordered: true });

  // Update reconciled cachedBalance on affected accounts inside the same ACID transaction
  for (const [accountId, nextBalance] of updatedBalances.entries()) {
    await LedgerAccount.updateOne(
      { _id: accountId },
      { $set: { cachedBalance: nextBalance } },
      { session }
    );
  }

  return {
    journalRef,
    entryGroupId,
    entries: inserted,
    totalDebits,
    totalCredits
  };
}

export async function postPaymentCaptureJournal({
  merchant,
  customerId = null,
  paymentMethod = 'CARD_SIM',
  paymentOrderId,
  transactionId,
  amount,
  feeAmount,
  currency = 'USD',
  session
}) {
  const { clearing, feeRevenue } = await ensurePlatformAccounts(currency, session);
  const merchantPayable = await ensureMerchantAccount(
    merchant._id,
    merchant.businessName,
    currency,
    session
  );

  let sourceAccount = clearing;
  if (paymentMethod === 'WALLET_SIM' && customerId) {
    sourceAccount = await ensureCustomerWalletAccount(customerId, currency, session);
  }

  const netMerchantAmount = amount - feeAmount;
  const entries = [
    {
      account: sourceAccount,
      direction: 'DEBIT',
      amount,
      currency,
      entryType: 'PAYMENT_CAPTURE',
      description: `Capture payment ${paymentOrderId} via ${paymentMethod}`
    },
    {
      account: merchantPayable,
      direction: 'CREDIT',
      amount: netMerchantAmount,
      currency,
      entryType: 'PAYMENT_CAPTURE',
      description: `Merchant net receivable for ${paymentOrderId}`
    }
  ];

  if (feeAmount > 0) {
    entries.push({
      account: feeRevenue,
      direction: 'CREDIT',
      amount: feeAmount,
      currency,
      entryType: 'PLATFORM_FEE',
      description: `Platform processing fee for ${paymentOrderId}`
    });
  }

  return postJournal({
    entries,
    paymentOrderId,
    transactionId,
    session
  });
}

export async function postRefundJournal({
  merchant,
  customerId = null,
  paymentMethod = 'CARD_SIM',
  paymentOrderId,
  transactionId,
  refundId,
  refundAmount,
  feeReversal,
  currency = 'USD',
  session
}) {
  const { clearing, feeRevenue } = await ensurePlatformAccounts(currency, session);
  const merchantPayable = await ensureMerchantAccount(
    merchant._id,
    merchant.businessName,
    currency,
    session
  );

  let destinationAccount = clearing;
  if (paymentMethod === 'WALLET_SIM' && customerId) {
    destinationAccount = await ensureCustomerWalletAccount(customerId, currency, session);
  }

  const merchantReversal = refundAmount - feeReversal;
  const entries = [
    {
      account: merchantPayable,
      direction: 'DEBIT',
      amount: merchantReversal,
      currency,
      entryType: 'REFUND_REVERSAL',
      description: `Refund debit against merchant payable for ${refundId}`
    },
    {
      account: destinationAccount,
      direction: 'CREDIT',
      amount: refundAmount,
      currency,
      entryType: 'REFUND_REVERSAL',
      description: `Refund payout to ${paymentMethod} for ${refundId}`
    }
  ];

  if (feeReversal > 0) {
    entries.push({
      account: feeRevenue,
      direction: 'DEBIT',
      amount: feeReversal,
      currency,
      entryType: 'FEE_REVERSAL',
      description: `Proportional platform fee reversal for ${refundId}`
    });
  }

  return postJournal({
    entries,
    paymentOrderId,
    transactionId,
    refundId,
    session
  });
}

export async function postWalletTopupJournal({
  customerId,
  amount,
  currency = 'USD',
  description = 'Simulated wallet funding',
  session
}) {
  const { clearing } = await ensurePlatformAccounts(currency, session);
  const wallet = await ensureCustomerWalletAccount(customerId, currency, session);

  return postJournal({
    entries: [
      {
        account: clearing,
        direction: 'DEBIT',
        amount,
        currency,
        entryType: 'WALLET_TOPUP',
        description
      },
      {
        account: wallet,
        direction: 'CREDIT',
        amount,
        currency,
        entryType: 'WALLET_TOPUP',
        description
      }
    ],
    session
  });
}
