import mongoose from 'mongoose';

const ledgerEntrySchema = new mongoose.Schema(
  {
    journalRef: { type: String, required: true, index: true },
    entryGroupId: { type: String, required: true, index: true },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LedgerAccount',
      required: true,
      index: true
    },
    accountCode: { type: String, required: true, uppercase: true },
    paymentOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentOrder',
      default: null,
      index: true
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
      index: true
    },
    refundId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Refund',
      default: null,
      index: true
    },
    direction: {
      type: String,
      enum: ['DEBIT', 'CREDIT'],
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: 'Ledger amount must be integer minor units' }
    },
    currency: { type: String, default: 'USD', uppercase: true },
    entryType: {
      type: String,
      enum: [
        'PAYMENT_CAPTURE',
        'PLATFORM_FEE',
        'REFUND_REVERSAL',
        'FEE_REVERSAL',
        'WALLET_TOPUP',
        'SETTLEMENT',
        'ADJUSTMENT'
      ],
      required: true
    },
    description: { type: String, required: true, trim: true },
    immutable: { type: Boolean, default: true, immutable: true },
    postedAt: { type: Date, default: Date.now, immutable: true }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'LedgerEntries'
  }
);

ledgerEntrySchema.index({ accountId: 1, postedAt: -1 });
ledgerEntrySchema.index({ journalRef: 1, direction: 1 });

function blockMutation() {
  throw new Error('LedgerEntry records are strictly immutable and cannot be modified or deleted.');
}

ledgerEntrySchema.pre('updateOne', blockMutation);
ledgerEntrySchema.pre('updateMany', blockMutation);
ledgerEntrySchema.pre('findOneAndUpdate', blockMutation);
ledgerEntrySchema.pre('deleteOne', blockMutation);
ledgerEntrySchema.pre('deleteMany', blockMutation);
ledgerEntrySchema.pre('findOneAndDelete', blockMutation);

export const LedgerEntry = mongoose.model('LedgerEntry', ledgerEntrySchema);
