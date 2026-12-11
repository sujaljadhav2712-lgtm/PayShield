# PayShield — System Architecture

## 1. High-Level Modular Monolith Architecture

```mermaid
flowchart LR
    Client["React + Vite + Redux UI"] -->|HTTPS REST /api/v1| Express["Express Gateway (Helmet, CORS, RateLimit, Zod)"]
    MerchantApp["External Merchant Server"] -->|x-api-key + Idempotency-Key| Express
    Client <-->|WebSocket JWT Auth| SocketIO["Socket.IO Server"]

    Express --> Controllers["Controllers (Thin HTTP Layer)"]
    Controllers --> Services["Service Layer (Business & Financial Rules)"]

    Services --> AuthSvc["Auth & API Key Service"]
    Services --> PaySvc["Payment & Refund Engine"]
    Services --> LedgerSvc["Double-Entry Ledger Service"]
    Services --> IdemSvc["Idempotency Lock Service"]
    Services --> FraudSvc["Fraud Scoring Engine"]
    Services --> ReconSvc["Reconciliation Service"]

    PaySvc -->|"ACID Session"| Mongo[("MongoDB Replica Set (rs0)")]
    LedgerSvc -->|"Immutable Entries"| Mongo
    Services --> Redis[("Redis Cache / RateLimit / Queue")]

    PaySvc -->|Post-Commit| WebhookWorker["Async Webhook Worker"]
    WebhookWorker -->|HMAC-SHA256 POST| Receiver["Merchant Webhook URL"]
```

## 2. Payment Processing & Double-Entry Ledger Flow

```mermaid
sequenceDiagram
    autonumber
    participant C as Client / Merchant
    participant API as Express PaymentController
    participant Idem as IdempotencyService
    participant Pay as PaymentService
    participant Fraud as FraudService
    participant Ledger as LedgerService
    participant DB as MongoDB Replica Set
    participant WH as WebhookService

    C->>API: POST /payments/orders/:orderId/process (Idempotency-Key)
    API->>Idem: acquireIdempotency(key, scopeId, requestHash)
    alt Replay Completed
        Idem-->>API: Cached Response (X-Idempotent-Replay: true)
        API-->>C: 200 OK (Original Result)
    else New Request
        API->>Pay: processPayment(...)
        Pay->>DB: Start ClientSession + withTransaction
        Pay->>Pay: Validate Order Transition (CREATED/PENDING -> PROCESSING)
        Pay->>Fraud: evaluateTransactionRisk(merchant, customer, amount)
        Fraud-->>Pay: { riskScore, riskLevel, triggeredRules }
        alt Simulated Outcome = AUTO_SUCCESS
            Pay->>Ledger: postPaymentCaptureJournal(amount, fee)
            Ledger->>Ledger: Assert sum(DEBIT) === sum(CREDIT) & non-negative invariants
            Ledger->>DB: Insert immutable LedgerEntries + update cachedBalance
            Pay->>DB: Update PaymentOrder -> SUCCESS, insert Transaction + FraudAlert (if flagged)
        else Simulated Decline
            Pay->>DB: Update PaymentOrder -> FAILED, insert Transaction (no capture journal)
        end
        Pay->>DB: Commit ACID Transaction
        Pay->>Idem: completeIdempotency(200, body)
        Pay--)WH: Enqueue payment.succeeded / payment.failed / fraud.flagged
        Pay-->>C: 200 OK (Order, Transaction, JournalRef)
    end
```

## 3. Payment Order State Machine

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> PENDING: Checkout initiated
    CREATED --> PROCESSING: Direct process
    CREATED --> CANCELLED: User/Merchant cancel
    PENDING --> PROCESSING: Processor started
    PENDING --> CANCELLED: User/Merchant cancel
    PENDING --> FAILED: Pre-auth failure
    PROCESSING --> SUCCESS: Capture & Ledger Posted
    PROCESSING --> FAILED: Simulated decline/timeout
    SUCCESS --> REFUNDED: Full amount refunded
    FAILED --> [*]
    CANCELLED --> [*]
    REFUNDED --> [*]
```
