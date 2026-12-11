import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true
    },
    customerCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true
    },
    phone: { type: String, trim: true, default: '' },
    billingAddress: {
      line1: { type: String, default: '' },
      city: { type: String, default: '' },
      country: { type: String, default: 'US' },
      postalCode: { type: String, default: '' }
    },
    kycStatus: {
      type: String,
      enum: ['basic', 'verified'],
      default: 'basic'
    },
    defaultCurrency: { type: String, default: 'USD', uppercase: true },
    riskProfile: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'LOW'
    },
    walletAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LedgerAccount',
      default: null
    },
    isSeededDemo: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'Customers'
  }
);

export const Customer = mongoose.model('Customer', customerSchema);
