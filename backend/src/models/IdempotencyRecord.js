import mongoose from 'mongoose';

const idempotencyRecordSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 128 },
    scopeId: { type: String, required: true }, // merchantId or userId scope
    operation: {
      type: String,
      enum: ['CREATE_PAYMENT', 'PROCESS_PAYMENT', 'CREATE_REFUND'],
      required: true
    },
    requestHash: { type: String, required: true },
    status: {
      type: String,
      enum: ['IN_PROGRESS', 'COMPLETED', 'FAILED'],
      default: 'IN_PROGRESS'
    },
    responseStatusCode: { type: Number, default: null },
    responseBody: { type: mongoose.Schema.Types.Mixed, default: null },
    resourceId: { type: String, default: null },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
      index: { expires: 0 }
    }
  },
  {
    timestamps: true,
    collection: 'IdempotencyRecords'
  }
);

idempotencyRecordSchema.index({ scopeId: 1, operation: 1, key: 1 }, { unique: true });

export const IdempotencyRecord = mongoose.model('IdempotencyRecord', idempotencyRecordSchema);
