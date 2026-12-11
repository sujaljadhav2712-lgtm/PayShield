# PayShield — Project Documentation

## 1. Product Vision & Scope

PayShield simulates an enterprise payment gateway and risk monitoring platform. Its primary objective is to demonstrate production-grade backend financial engineering paired with a responsive, role-tailored FinTech SaaS dashboard.

All monetary values are stored as **integers in minor units** (e.g., `$100.00` = `10000` cents) to eliminate IEEE-754 floating-point rounding drift.

## 2. Module Responsibilities

| Module | Backend Location | Responsibility |
| :--- | :--- | :--- |
| **A. Auth & Users** | `authService.js`, `authController.js` | Registration, bcrypt hashing, JWT access + httpOnly refresh rotation, lockout after 5 failures, forgot/reset password |
| **B. Merchant Management** | `merchantController.js`, `adminController.js` | Onboarding lifecycle, per-txn & daily limits, SHA-256 hashed API keys, strict tenant isolation |
| **C. Payment Engine** | `paymentService.js`, `paymentController.js` | Order creation, validated state machine, simulated rail outcomes, receipts |
| **D. Double-Entry Ledger** | `ledgerService.js`, `LedgerEntry.js` | Immutable posted entries, `Debits === Credits` invariant, live balance computation, negative balance guards |
| **E. Idempotency** | `idempotencyService.js`, `IdempotencyRecord.js` | Canonical SHA-256 payload hashing, concurrent duplicate protection, `X-Idempotent-Replay` responses |
| **F. Refund Management** | `refundService.js`, `refundController.js` | Partial & full refunds, remaining balance enforcement, proportional fee reversal journals |
| **G. Fraud Engine** | `fraudService.js`, `fraudController.js` | Rule-based scoring (`0–100`), `LOW`/`MEDIUM`/`HIGH` risk flags, admin decision logs |
| **H. API Security** | `auth.js`, `rateLimiter.js`, `sanitize.js` | Helmet headers, CORS, Zod validation, NoSQL operator stripping, Redis/memory rate limiting |
| **I. Webhook System** | `webhookService.js`, `webhookWorker.js` | AES-256-GCM encrypted secrets, HMAC-SHA256 signatures, exponential backoff retries |
| **J. Real-Time Events** | `socketService.js`, `notificationService.js` | Authenticated Socket.IO rooms (`user:<id>`, `merchant:<id>`, `admins`) |
| **K. Reconciliation** | `reconciliationService.js` | Non-destructive comparison of payments/refunds vs. ledger entries and cached balances |
| **L. Analytics** | `analyticsService.js` | MongoDB aggregation pipelines for volume, success rate, methods, fraud, and trends |
