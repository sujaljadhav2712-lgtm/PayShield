import mongoose from 'mongoose';

const discrepancySchema = new mongoose.Schema(
  {
    paymentOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PaymentOrder', default: null },
    transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
    refundId: { type: mongoose.Schema.Types.ObjectId, ref: 'Refund', default: null },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'LedgerAccount', default: null },
    issueType: {
      type: String,
      enum: [
        'MISSING_LEDGER_ENTRY',
        'AMOUNT_MISMATCH',
        'UNBALANCED_JOURNAL',
        'ORPHAN_LEDGER_ENTRY',
        'CACHED_BALANCE_DRIFT'
      ],
      required: true
    },
    expectedAmount: { type: Number, default: 0 },
    ledgerAmount: { type: Number, default: 0 },
    details: { type: String, default: '' }
  },
  { _id: false }
);

const reconciliationReportSchema = new mongoose.Schema(
  {
    reportId: { type: String, required: true, unique: true, index: true },
    runBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    totalPaymentsChecked: { type: Number, default: 0 },
    totalRefundsChecked: { type: Number, default: 0 },
    totalJournalsChecked: { type: Number, default: 0 },
    matchedCount: { type: Number, default: 0 },
    discrepancyCount: { type: Number, default: 0 },
    totalExpectedVolume: { type: Number, default: 0 },
    totalLedgerVolume: { type: Number, default: 0 },
    discrepancies: { type: [discrepancySchema], default: [] },
    status: {
      type: String,
      enum: ['COMPLETED', 'DISCREPANCIES_FOUND'],
      required: true
    },
    notes: { type: String, default: '' }
  },
  {
    timestamps: true,
    collection: 'ReconciliationReports'
  }
);

reconciliationReportSchema.index({ createdAt: -1 });

export const ReconciliationReport = mongoose.model(
  'ReconciliationReport',
  reconciliationReportSchema
);
