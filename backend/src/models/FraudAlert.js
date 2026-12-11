import mongoose from 'mongoose';

const triggeredRuleSchema = new mongoose.Schema(
  {
    ruleCode: { type: String, required: true },
    ruleName: { type: String, required: true },
    score: { type: Number, required: true },
    details: { type: String, default: '' }
  },
  { _id: false }
);

const decisionLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['OPENED', 'UNDER_REVIEW', 'CONFIRMED_FRAUD', 'FALSE_POSITIVE', 'DISMISSED'],
      required: true
    },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    role: { type: String, default: 'system' },
    notes: { type: String, default: '' },
    decidedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const fraudAlertSchema = new mongoose.Schema(
  {
    alertId: { type: String, required: true, unique: true, index: true },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      required: true,
      index: true
    },
    paymentOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentOrder',
      required: true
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
      default: null
    },
    riskScore: { type: Number, required: true, min: 0, max: 100 },
    riskLevel: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      required: true,
      index: true
    },
    triggeredRules: { type: [triggeredRuleSchema], default: [] },
    status: {
      type: String,
      enum: ['OPEN', 'UNDER_REVIEW', 'CONFIRMED_FRAUD', 'FALSE_POSITIVE', 'DISMISSED'],
      default: 'OPEN',
      index: true
    },
    decisionLog: { type: [decisionLogSchema], default: [] },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null }
  },
  {
    timestamps: true,
    collection: 'FraudAlerts'
  }
);

fraudAlertSchema.index({ status: 1, riskLevel: 1, createdAt: -1 });
fraudAlertSchema.index({ merchantId: 1, createdAt: -1 });

export const FraudAlert = mongoose.model('FraudAlert', fraudAlertSchema);
