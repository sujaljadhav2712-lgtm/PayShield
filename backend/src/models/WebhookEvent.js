import mongoose from 'mongoose';

const deliveryAttemptSchema = new mongoose.Schema(
  {
    attemptNumber: { type: Number, required: true },
    attemptedAt: { type: Date, default: Date.now },
    statusCode: { type: Number, default: null },
    responseBody: { type: String, default: '' },
    error: { type: String, default: '' },
    durationMs: { type: Number, default: 0 }
  },
  { _id: false }
);

const webhookEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    endpointId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WebhookEndpoint',
      required: true,
      index: true
    },
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },
    eventType: { type: String, required: true, index: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    signature: { type: String, default: '' },
    status: {
      type: String,
      enum: ['PENDING', 'DELIVERED', 'RETRYING', 'FAILED'],
      default: 'PENDING',
      index: true
    },
    attemptCount: { type: Number, default: 0, min: 0 },
    maxAttempts: { type: Number, default: 5, min: 1 },
    nextRetryAt: { type: Date, default: Date.now, index: true },
    lastStatusCode: { type: Number, default: null },
    lastError: { type: String, default: null },
    deliveredAt: { type: Date, default: null },
    deliveryAttempts: { type: [deliveryAttemptSchema], default: [] }
  },
  {
    timestamps: true,
    collection: 'WebhookEvents'
  }
);

webhookEventSchema.index({ status: 1, nextRetryAt: 1 });
webhookEventSchema.index({ merchantId: 1, createdAt: -1 });

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
