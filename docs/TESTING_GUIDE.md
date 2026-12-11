# PayShield — Testing Guide

## 1. Automated Backend Test Suite

The backend test suite uses **Jest**, **Supertest**, and **`mongodb-memory-server` (`MongoMemoryReplSet`)**, exercising real MongoDB replica-set multi-document ACID transactions locally without needing an external MongoDB server.

### Running Tests
```bash
npm --prefix backend test
```

### Verified Test Suites
1. **`tests/auth.test.js`**
   - Customer and merchant registration, login, `httpOnly` refresh cookie rotation, and logout invalidation.
   - Account lockout (`423 ACCOUNT_LOCKED`) after 5 failed attempts and password reset recovery.
   - Backend RBAC and strict merchant data isolation (`403 Forbidden` across merchants).
2. **`tests/paymentsLedger.test.js`**
   - Successful payment capture, fee calculation, and **double-entry invariant** (`sum(DEBIT) === sum(CREDIT)`).
   - `LedgerEntry` immutability (rejects `updateOne` mutations).
   - Invalid payment state transitions (`409 INVALID_STATE_TRANSITION`).
   - Failed payment simulation (`INSUFFICIENT_FUNDS`) producing zero capture ledger entries.
   - Idempotency replay (`X-Idempotent-Replay: true`), payload mismatch rejection (`409 IDEMPOTENCY_PAYLOAD_MISMATCH`), and concurrent `Promise.all` burst creating exactly 1 `PaymentOrder`.
   - Rejection of unbalanced journals (`LedgerImbalanceError`) and prevention of negative balances on `WALLET_SIM` (`409 INSUFFICIENT_LEDGER_BALANCE`).
   - Partial and full refunds, over-refund rejection (`400 REFUND_EXCEEDS_PAYMENT`), and net-zero merchant payable balance after full refund.
3. **`tests/fraudWebhooksReconciliation.test.js`**
   - High-amount fraud alert generation (`OPEN`) distinguishing suspicious activity from admin-reviewed `FALSE_POSITIVE` / `CONFIRMED_FRAUD` with decision logs.
   - HMAC-SHA256 webhook signature verification (`timingSafeEqual`) and retry backoff (`RETRYING` → `DELIVERED`) without reversing committed payments.
   - Clean reconciliation (`0` discrepancies) and detection of out-of-band imbalanced ledger entries (`DISCREPANCIES_FOUND`).
4. **`tests/securityRateLimit.test.js`**
   - Hashed API key authentication, scope enforcement (`403 INSUFFICIENT_SCOPE`), and key revocation (`401`).
   - Rate limiter enforcement returning `429 RATE_LIMIT_EXCEEDED`.
5. **`tests/seedAnalytics.test.js`**
   - Executes `seedDatabase` against `MongoMemoryReplSet`, verifies seeded admin authentication, database analytics aggregations, and baseline reconciliation report (`0` discrepancies).

## 2. Frontend Build Verification
```bash
npm --prefix frontend run build
```
