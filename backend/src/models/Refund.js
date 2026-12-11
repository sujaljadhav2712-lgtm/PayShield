import mongoose from 'mongoose';

const refundSchema = new mongoose.Schema(
  {
    refundId: { type: String, required: true, unique: true, index: true },
    paymentOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentOrder',
      required: true,
      index: true
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      required: true,
      index: true
    },
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: 'Refund amount must be integer minor units' }
    },
    currency: { type: String, default: 'USD', uppercase: true },
    refundType: {
      type: String,
      enum: ['FULL', 'PARTIAL'],
      required: true
    },
    reason: { type: String, required: true, trim: true, maxlength: 300 },
    status: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'REJECTED'],
      default: 'PENDING',
      index: true
    },
    journalRef: { type: String, default: null, index: true },
    failureReason: { type: String, default: null },
    processedAt: { type: Date, default: null }
  },
  {
    timestamps: true,
    collection: 'Refunds'
  }
);

refundSchema.index({ merchantId: 1, createdAt: -1 });
refundSchema.index({ paymentOrderId: 1, status: 1 });

export const Refund = mongoose.model('Refund', refundSchema);
