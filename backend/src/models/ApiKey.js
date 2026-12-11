import mongoose from 'mongoose';

export const API_KEY_SCOPES = [
  'payments:read',
  'payments:write',
  'refunds:write',
  'webhooks:read'
];

const apiKeySchema = new mongoose.Schema(
  {
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    keyPrefix: { type: String, required: true, index: true },
    keyHash: { type: String, required: true, unique: true, select: false },
    scopes: {
      type: [String],
      enum: API_KEY_SCOPES,
      default: ['payments:read', 'payments:write', 'refunds:write']
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'REVOKED'],
      default: 'ACTIVE',
      index: true
    },
    lastUsedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    revokedAt: { type: Date, default: null }
  },
  {
    timestamps: true,
    collection: 'ApiKeys'
  }
);

apiKeySchema.index({ merchantId: 1, status: 1 });

export const ApiKey = mongoose.model('ApiKey', apiKeySchema);
