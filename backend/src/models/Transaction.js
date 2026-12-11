import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema(
  {
    transactionId: { type: String, required: true, unique: true, index: true },
    paymentOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentOrder',
      required: true,
      index: true
    },
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
      index: true
    },
    type: {
      type: String,
      enum: ['PAYMENT', 'REFUND'],
      default: 'PAYMENT',
      index: true
    },
    status: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED'],
      required: true,
      index: true
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: 'Amount must be integer minor units' }
    },
    feeAmount: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Fee amount must be integer minor units' }
    },
    netMerchantAmount: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Net amount must be integer minor units' }
    },
    currency: { type: String, default: 'USD', uppercase: true },
    paymentMethod: {
      type: String,
      enum: ['CARD_SIM', 'UPI_SIM', 'BANK_SIM', 'WALLET_SIM'],
      default: 'CARD_SIM'
    },
    cardLast4: { type: String, default: '4242', maxlength: 4 },
    simulationOutcome: {
      type: String,
      enum: [
        'AUTO_SUCCESS',
        'FORCE_FAIL',
        'INSUFFICIENT_FUNDS',
        'NETWORK_TIMEOUT',
        'HIGH_RISK_TEST'
      ],
      default: 'AUTO_SUCCESS'
    },
    failureReason: { type: String, default: null },
    riskScore: { type: Number, default: 0, min: 0, max: 100 },
    riskLevel: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'LOW',
      index: true
    },
    fraudStatus: {
      type: String,
      enum: ['CLEAN', 'FLAGGED', 'CONFIRMED_FRAUD', 'CLEARED'],
      default: 'CLEAN',
      index: true
    },
    journalRef: { type: String, default: null, index: true },
    processedAt: { type: Date, default: null },
    isSeededDemo: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'Transactions'
  }
);

transactionSchema.index({ merchantId: 1, createdAt: -1 });
transactionSchema.index({ customerId: 1, createdAt: -1 });
transactionSchema.index({ status: 1, createdAt: -1 });
transactionSchema.index({ fraudStatus: 1, riskLevel: 1 });

export const Transaction = mongoose.model('Transaction', transactionSchema);
