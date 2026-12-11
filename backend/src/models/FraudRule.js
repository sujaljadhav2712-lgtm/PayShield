import mongoose from 'mongoose';

const fraudRuleSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    enabled: { type: Boolean, default: true, index: true },
    weight: { type: Number, required: true, min: 1, max: 100 },
    severity: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'MEDIUM'
    },
    thresholdConfig: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  {
    timestamps: true,
    collection: 'FraudRules'
  }
);

export const FraudRule = mongoose.model('FraudRule', fraudRuleSchema);
