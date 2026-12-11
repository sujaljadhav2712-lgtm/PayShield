import mongoose from 'mongoose';

const ledgerAccountSchema = new mongoose.Schema(
  {
    accountCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE'],
      required: true
    },
    ownerType: {
      type: String,
      enum: ['PLATFORM', 'MERCHANT', 'CUSTOMER', 'CLEARING'],
      required: true,
      index: true
    },
    ownerId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    currency: { type: String, default: 'USD', uppercase: true },
    allowNegative: { type: Boolean, default: false },
    // Reconciled cache only; authoritative balance is always computed from LedgerEntries
    cachedBalance: {
      type: Number,
      default: 0,
      validate: { validator: Number.isInteger, message: 'Balance must be integer minor units' }
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'FROZEN'],
      default: 'ACTIVE'
    }
  },
  {
    timestamps: true,
    collection: 'LedgerAccounts'
  }
);

ledgerAccountSchema.index({ ownerType: 1, ownerId: 1, currency: 1 });

export const LedgerAccount = mongoose.model('LedgerAccount', ledgerAccountSchema);
