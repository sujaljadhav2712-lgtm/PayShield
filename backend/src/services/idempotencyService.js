import { IdempotencyRecord } from '../models/index.js';
import { canonicalStringify, sha256 } from '../utils/crypto.js';
import { ConflictError } from '../utils/errors.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function acquireIdempotency({ key, scopeId, operation, payload }) {
  if (!key) {
    return { enabled: false };
  }

  const requestHash = sha256(canonicalStringify(payload));

  try {
    const record = await IdempotencyRecord.create({
      key,
      scopeId: String(scopeId),
      operation,
      requestHash,
      status: 'IN_PROGRESS'
    });
    return { enabled: true, isReplay: false, record };
  } catch (err) {
    if (err?.code !== 11000) {
      throw err;
    }

    let existing = await IdempotencyRecord.findOne({
      key,
      scopeId: String(scopeId),
      operation
    }).lean();

    if (!existing) {
      throw new ConflictError(
        'Concurrent idempotency conflict detected',
        'IDEMPOTENCY_CONFLICT'
      );
    }

    if (existing.requestHash !== requestHash) {
      throw new ConflictError(
        'Idempotency key cannot be reused with a different request payload',
        'IDEMPOTENCY_PAYLOAD_MISMATCH'
      );
    }

    // Wait briefly if the original concurrent request is still finishing
    for (let i = 0; i < 6 && existing?.status === 'IN_PROGRESS'; i += 1) {
      await sleep(120);
      existing = await IdempotencyRecord.findOne({
        key,
        scopeId: String(scopeId),
        operation
      }).lean();
    }

    if (existing?.status === 'COMPLETED') {
      return {
        enabled: true,
        isReplay: true,
        statusCode: existing.responseStatusCode || 200,
        body: existing.responseBody
      };
    }

    if (existing?.status === 'IN_PROGRESS') {
      throw new ConflictError(
        'A request with this Idempotency-Key is currently being processed',
        'IDEMPOTENCY_IN_PROGRESS'
      );
    }

    // If previous attempt failed unexpectedly, allow re-claiming the lock
    const reclaimed = await IdempotencyRecord.findOneAndUpdate(
      { _id: existing._id, status: 'FAILED', requestHash },
      { $set: { status: 'IN_PROGRESS' } },
      { new: true }
    );
    if (!reclaimed) {
      throw new ConflictError(
        'Idempotent request conflict; retry with a new key',
        'IDEMPOTENCY_CONFLICT'
      );
    }

    return { enabled: true, isReplay: false, record: reclaimed };
  }
}

export async function completeIdempotency({ recordId, statusCode, body, resourceId = null }) {
  if (!recordId) return;
  await IdempotencyRecord.updateOne(
    { _id: recordId },
    {
      $set: {
        status: 'COMPLETED',
        responseStatusCode: statusCode,
        responseBody: body,
        resourceId: resourceId ? String(resourceId) : null
      }
    }
  );
}

export async function failIdempotency({ recordId }) {
  if (!recordId) return;
  await IdempotencyRecord.updateOne(
    { _id: recordId },
    { $set: { status: 'FAILED' } }
  );
}
