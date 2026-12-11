import mongoose from 'mongoose';

export const WEBHOOK_EVENT_TYPES = [
  'payment.created',
  'payment.succeeded',
  'payment.failed',
  'payment.cancelled',
  'refund.succeeded',
  'fraud.flagged'
];

const webhookEndpointSchema = new mongoose.Schema(
  {
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Merchant',
      required: true,
      index: true
    },
    url: {
      type: String,
      required: true,
      trim: true,
      match: [/^https?:\/\/.+/, 'Webhook URL must begin with http:// or https://']
    },
    description: { type: String, trim: true, maxlength: 200, default: '' },
    signingSecretEncrypted: { type: String, required: true, select: false },
    secretPreview: { type: String, required: true },
    subscribedEvents: {
      type: [String],
      enum: WEBHOOK_EVENT_TYPES,
      default: ['payment.succeeded', 'payment.failed', 'refund.succeeded']
    },
    isActive: { type: Boolean, default: true, index: true }
  },
  {
    timestamps: true,
    collection: 'WebhookEndpoints'
  }
);

webhookEndpointSchema.index({ merchantId: 1, isActive: 1 });

export const WebhookEndpoint = mongoose.model('WebhookEndpoint', webhookEndpointSchema);
