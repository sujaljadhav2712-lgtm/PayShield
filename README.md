# PayShield — Simulated FinTech Payment Gateway & Fraud Detection Platform

PayShield is a full-stack MERN (MongoDB, Express.js, React, Node.js) simulated payment gateway platform engineered to model real-world financial technology infrastructure: **strict payment state machines, immutable double-entry bookkeeping, atomic ACID transactions, idempotency locking, rule-based fraud detection, HMAC-signed webhooks, real-time Socket.IO telemetry, and ledger reconciliation.**

> **Disclaimer:** All payments, balances, wallets, and settlements in PayShield are **100% simulated**. PayShield does not connect to real banking rails, card networks, or live financial accounts.

## Core Capabilities

- **Role-Based Portals & Enforcement:** Dedicated Customer, Merchant, and Administrator portals enforced on the backend via JWT + RBAC middleware and SHA-256 hashed Merchant API keys.
- **Payment Processing State Machine:** Validated order lifecycle (`CREATED → PENDING → PROCESSING → SUCCESS | FAILED | CANCELLED | REFUNDED`) rejecting illegal transitions (`409 Conflict`).
- **Double-Entry Accounting Ledger:** Every payment capture and refund posts balanced, immutable `DEBIT` and `CREDIT` journal entries inside MongoDB replica-set ACID transactions (`Total Debits === Total Credits`), enforcing non-negative balances on restricted accounts.
- **Idempotency & Concurrency Protection:** `Idempotency-Key` request hashing with compound unique indexes prevents duplicate charges on network retries and concurrent bursts while rejecting payload mismatches.
- **Full & Partial Refunds:** Enforces remaining refundable limits, posts proportional fee reversals, and preserves full auditability.
- **Rule-Based Fraud Engine:** Evaluates velocity bursts, high-value amounts, repeated failures, rapid attempts, and duplicate amount patterns with configurable thresholds and human analyst decision logs.
- **HMAC-SHA256 Webhooks:** Asynchronous event delivery with encrypted secrets at rest, `X-PayShield-Signature` headers, exponential backoff retries, and delivery attempt logs.
- **Automated Reconciliation:** Audits payment and refund records against immutable ledger entries and cached account balances without silently altering history.

## Quick Start

1. See [`docs/SETUP_GUIDE.md`](docs/SETUP_GUIDE.md) for Docker Compose and local setup instructions.
2. Copy `.env.example` to `.env` and configure secrets.
3. Run the automated backend test suite (uses `MongoMemoryReplSet` — no external MongoDB required):
   ```bash
   npm --prefix backend test
   ```
4. Build the frontend:
   ```bash
   npm --prefix frontend run build
   ```

## Seeded Demo Credentials

After running `npm --prefix backend run seed`:

| Role | Email | Password |
| :--- | :--- | :--- |
| Administrator | `admin@payshield.dev` | `PayShield@123` |
| Merchant (NovaTech) | `merchant@payshield.dev` | `PayShield@123` |
| Customer (Liam) | `customer@payshield.dev` | `PayShield@123` |

## Documentation Index

| Document | Description |
| :--- | :--- |
| [`docs/PROJECT_DOCUMENTATION.md`](docs/PROJECT_DOCUMENTATION.md) | Vision, module breakdown, and engineering rationale |
| [`docs/SYSTEM_ARCHITECTURE.md`](docs/SYSTEM_ARCHITECTURE.md) | Modular monolith architecture, Mermaid sequence & flow diagrams |
| [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) | All 17 MongoDB collections, indexes, and ER relationships |
| [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) | REST API v1 endpoints, headers, payloads, and Postman collection |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Authentication, RBAC, API key hashing, encryption, and rate limiting |
| [`docs/TESTING_GUIDE.md`](docs/TESTING_GUIDE.md) | Automated Jest + Supertest coverage and financial invariant tests |
| [`docs/SETUP_GUIDE.md`](docs/SETUP_GUIDE.md) | Docker Compose, replica set, Redis, and local execution steps |
| [`docs/ENVIRONMENT_VARIABLES.md`](docs/ENVIRONMENT_VARIABLES.md) | Complete reference of `.env` configuration variables |
| [`docs/DEVELOPMENT_PROGRESS.md`](docs/DEVELOPMENT_PROGRESS.md) | Build milestones, verification results, and environment notes |
