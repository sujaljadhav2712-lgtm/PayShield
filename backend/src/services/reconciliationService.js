import {
  LedgerAccount,
  LedgerEntry,
  ReconciliationReport,
  Refund,
  Transaction
} from '../models/index.js';
import { generatePrefixedId } from '../utils/crypto.js';
import { computeAccountBalance } from './ledgerService.js';
import { recordAuditLog } from './auditService.js';

/**
 * Reconciles payment/refund records against immutable ledger entries and account balances.
 * Never silently alters financial records.
 */
export async function runReconciliation({ startDate, endDate, runByUserId, notes = '', reqMeta = {} }) {
  const periodStart = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const periodEnd = endDate ? new Date(endDate) : new Date();

  const dateFilter = { createdAt: { $gte: periodStart, $lte: periodEnd } };

  const [paymentTxns, refunds, ledgerEntries, accounts] = await Promise.all([
    Transaction.find({ ...dateFilter, type: 'PAYMENT', status: 'SUCCESS' }).lean(),
    Refund.find({ ...dateFilter, status: 'SUCCESS' }).lean(),
    LedgerEntry.find({ postedAt: { $gte: periodStart, $lte: periodEnd } }).lean(),
    LedgerAccount.find().lean()
  ]);

  const discrepancies = [];
  let matchedCount = 0;
  let totalExpectedVolume = 0;

  // Index ledger entries by transactionId, refundId, and journalRef
  const entriesByTxn = new Map();
  const entriesByRefund = new Map();
  const entriesByJournal = new Map();

  for (const entry of ledgerEntries) {
    if (entry.transactionId) {
      const k = String(entry.transactionId);
      if (!entriesByTxn.has(k)) entriesByTxn.set(k, []);
      entriesByTxn.get(k).push(entry);
    }
    if (entry.refundId) {
      const k = String(entry.refundId);
      if (!entriesByRefund.has(k)) entriesByRefund.set(k, []);
      entriesByRefund.get(k).push(entry);
    }
    if (!entriesByJournal.has(entry.journalRef)) {
      entriesByJournal.set(entry.journalRef, []);
    }
    entriesByJournal.get(entry.journalRef).push(entry);
  }

  // 1. Verify every successful PAYMENT transaction has matching PAYMENT_CAPTURE debit/credit entries
  for (const txn of paymentTxns) {
    totalExpectedVolume += txn.amount;
    const entries = (entriesByTxn.get(String(txn._id)) || []).filter((e) => !e.refundId);

    if (!entries.length) {
      discrepancies.push({
        paymentOrderId: txn.paymentOrderId,
        transactionId: txn._id,
        issueType: 'MISSING_LEDGER_ENTRY',
        expectedAmount: txn.amount,
        ledgerAmount: 0,
        details: `No ledger entries found for successful payment ${txn.transactionId}`
      });
      continue;
    }

    const debitSum = entries
      .filter((e) => e.direction === 'DEBIT')
      .reduce((acc, e) => acc + e.amount, 0);
    const creditSum = entries
      .filter((e) => e.direction === 'CREDIT')
      .reduce((acc, e) => acc + e.amount, 0);

    if (debitSum !== creditSum) {
      discrepancies.push({
        paymentOrderId: txn.paymentOrderId,
        transactionId: txn._id,
        issueType: 'UNBALANCED_JOURNAL',
        expectedAmount: debitSum,
        ledgerAmount: creditSum,
        details: `Journal ${txn.journalRef} unbalanced: debits ${debitSum} !== credits ${creditSum}`
      });
    } else if (debitSum !== txn.amount) {
      discrepancies.push({
        paymentOrderId: txn.paymentOrderId,
        transactionId: txn._id,
        issueType: 'AMOUNT_MISMATCH',
        expectedAmount: txn.amount,
        ledgerAmount: debitSum,
        details: `Transaction ${txn.transactionId} amount ${txn.amount} differs from ledger capture ${debitSum}`
      });
    } else {
      matchedCount += 1;
    }
  }

  // 2. Verify every successful REFUND has matching balanced reversing ledger entries
  for (const refund of refunds) {
    const entries = entriesByRefund.get(String(refund._id)) || [];
    if (!entries.length) {
      discrepancies.push({
        paymentOrderId: refund.paymentOrderId,
        transactionId: refund.transactionId,
        refundId: refund._id,
        issueType: 'MISSING_LEDGER_ENTRY',
        expectedAmount: refund.amount,
        ledgerAmount: 0,
        details: `No reversing ledger entries found for refund ${refund.refundId}`
      });
      continue;
    }

    const debitSum = entries
      .filter((e) => e.direction === 'DEBIT')
      .reduce((acc, e) => acc + e.amount, 0);
    const creditSum = entries
      .filter((e) => e.direction === 'CREDIT')
      .reduce((acc, e) => acc + e.amount, 0);

    if (debitSum !== creditSum || creditSum !== refund.amount) {
      discrepancies.push({
        paymentOrderId: refund.paymentOrderId,
        transactionId: refund.transactionId,
        refundId: refund._id,
        issueType: debitSum !== creditSum ? 'UNBALANCED_JOURNAL' : 'AMOUNT_MISMATCH',
        expectedAmount: refund.amount,
        ledgerAmount: creditSum,
        details: `Refund ${refund.refundId} ledger mismatch (expected ${refund.amount}, got debits=${debitSum}, credits=${creditSum})`
      });
    } else {
      matchedCount += 1;
    }
  }

  // 3. Verify all journal groups in period are balanced
  let totalLedgerVolume = 0;
  for (const [journalRef, groupEntries] of entriesByJournal.entries()) {
    const debits = groupEntries
      .filter((e) => e.direction === 'DEBIT')
      .reduce((a, e) => a + e.amount, 0);
    const credits = groupEntries
      .filter((e) => e.direction === 'CREDIT')
      .reduce((a, e) => a + e.amount, 0);

    if (groupEntries.some((e) => e.entryType === 'PAYMENT_CAPTURE')) {
      totalLedgerVolume += debits;
    }

    if (debits !== credits) {
      discrepancies.push({
        issueType: 'UNBALANCED_JOURNAL',
        expectedAmount: debits,
        ledgerAmount: credits,
        details: `Journal ${journalRef} is unbalanced (debits=${debits}, credits=${credits})`
      });
    }
  }

  // 4. Verify LedgerAccount.cachedBalance matches true computed balance from LedgerEntries
  for (const account of accounts) {
    const computed = await computeAccountBalance(account._id, account.type);
    if (computed !== account.cachedBalance) {
      discrepancies.push({
        accountId: account._id,
        issueType: 'CACHED_BALANCE_DRIFT',
        expectedAmount: computed,
        ledgerAmount: account.cachedBalance,
        details: `Account ${account.accountCode} cachedBalance (${account.cachedBalance}) differs from computed ledger balance (${computed})`
      });
    }
  }

  const report = await ReconciliationReport.create({
    reportId: generatePrefixedId('REC'),
    runBy: runByUserId,
    periodStart,
    periodEnd,
    totalPaymentsChecked: paymentTxns.length,
    totalRefundsChecked: refunds.length,
    totalJournalsChecked: entriesByJournal.size,
    matchedCount,
    discrepancyCount: discrepancies.length,
    totalExpectedVolume,
    totalLedgerVolume,
    discrepancies,
    status: discrepancies.length === 0 ? 'COMPLETED' : 'DISCREPANCIES_FOUND',
    notes
  });

  await recordAuditLog({
    actorId: runByUserId,
    actorRole: 'admin',
    action: 'RECONCILIATION_RUN',
    resourceType: 'ReconciliationReport',
    resourceId: report.reportId,
    ipAddress: reqMeta.ipAddress,
    userAgent: reqMeta.userAgent,
    requestId: reqMeta.requestId,
    details: {
      totalPaymentsChecked: report.totalPaymentsChecked,
      discrepancyCount: report.discrepancyCount,
      status: report.status
    }
  });

  return report;
}
