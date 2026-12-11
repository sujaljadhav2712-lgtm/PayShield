import mongoose from 'mongoose';

export const PAYMENT_STATUSES = [
  'CREATED',
  'PENDING',
  'PROCESSING',
  'SUCCESS',
  'FAILED',
  'CANCELLED',
  'REFUNDED'
];

export const ALLOWED_PAYMENT_TRANSITIONS = {
  CREATED: ['PENDING', 'PROCESSING', 'CANCELLED'],
  PENDING: ['PROCESSING', 'CANCELLED', 'FAILED'],
  PROCESSING: ['SUCCESS', 'FAILED'],
  SUCCESS: ['REFUNDED'],
  FAILED: [],
  CANCELLED: [],
  REFUNDED: []
};

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: PAYMENT_STATUSES, required: true },
    reason: { type: String, default: '' },
    changedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const paymentOrderSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true, index: true },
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
    customerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: 'Amount must be integer minor units' }
    },
    refundedAmount: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Refunded amount must be integer minor units' }
    },
    currency: { type: String, default: 'USD', uppercase: true, minlength: 3, maxlength: 3 },
    description: { type: String, trim: true, maxlength: 300, default: 'Simulated payment order' },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'CREATED',
      index: true
    },
    refundStatus: {
      type: String,
      enum: ['NONE', 'PARTIAL', 'FULL'],
      default: 'NONE'
    },
    statusHistory: { type: [statusHistorySchema], default: [] },
    idempotencyKey: { type: String, default: null },
    receiptNumber: { type: String, default: null },
    failureReason: { type: String, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) },
    isSeededDemo: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'PaymentOrders'
  }
);

paymentOrderSchema.index({ merchantId: 1, createdAt: -1 });
paymentOrderSchema.index({ customerId: 1, createdAt: -1 });
paymentOrderSchema.index({ merchantId: 1, status: 1, createdAt: -1 });

export const PaymentOrder = mongoose.model('PaymentOrder', paymentOrderSchema);
