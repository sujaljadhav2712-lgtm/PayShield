import mongoose from 'mongoose';

const merchantSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true
    },
    merchantCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true
    },
    businessName: { type: String, required: true, trim: true, maxlength: 150 },
    legalName: { type: String, trim: true, maxlength: 150, default: '' },
    businessType: {
      type: String,
      enum: ['ecommerce', 'saas', 'marketplace', 'services', 'other'],
      default: 'ecommerce'
    },
    website: { type: String, trim: true, default: '' },
    supportEmail: { type: String, trim: true, lowercase: true, default: '' },
    onboardingStatus: {
      type: String,
      enum: ['pending', 'submitted', 'verified', 'rejected'],
      default: 'pending',
      index: true
    },
    status: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
      index: true
    },
    perTransactionLimit: {
      type: Number,
      default: 1000000, // $10,000.00 in cents
      min: 100,
      validate: { validator: Number.isInteger, message: 'Limit must be integer minor units' }
    },
    dailyLimit: {
      type: Number,
      default: 10000000, // $100,000.00 in cents
      min: 100,
      validate: { validator: Number.isInteger, message: 'Limit must be integer minor units' }
    },
    settlementCurrency: { type: String, default: 'USD', uppercase: true },
    feeBps: { type: Number, default: 200, min: 0, max: 2000 },
    defaultAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LedgerAccount',
      default: null
    },
    isSeededDemo: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'Merchants'
  }
);

merchantSchema.index({ status: 1, onboardingStatus: 1 });

export const Merchant = mongoose.model('Merchant', merchantSchema);
