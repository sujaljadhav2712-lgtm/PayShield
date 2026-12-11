# PayShield — Database Schema Documentation

PayShield uses **17 MongoDB collections** backed by Mongoose schemas with strict validation, integer minor-unit monetary values, and compound/unique indexes.

## Entity-Relationship Overview

```mermaid
erDiagram
    Users ||--o| Merchants : "owns (role=merchant)"
    Users ||--o| Customers : "owns (role=customer)"
    Merchants ||--o{ PaymentOrders : "receives"
    Customers ||--o{ PaymentOrders : "initiates"
    PaymentOrders ||--o{ Transactions : "generates"
    PaymentOrders ||--o{ Refunds : "has"
    Transactions ||--o{ LedgerEntries : "posts"
    LedgerAccounts ||--o{ LedgerEntries : "tracks"
    Transactions ||--o| FraudAlerts : "triggers"
    Merchants ||--o{ ApiKeys : "authenticates"
    Merchants ||--o{ WebhookEndpoints : "configures"
    WebhookEndpoints ||--o{ WebhookEvents : "delivers"
```

## Collection Specifications

1. **Users (`Users`)**: `name`, `email` (unique), `passwordHash` (`select: false`), `role` (`customer|merchant|admin`), `status` (`active|suspended`), `failedLoginAttempts`, `lockUntil`, `resetPasswordTokenHash`, `refreshTokens[]` (hashed).
2. **Merchants (`Merchants`)**: `userId` (unique ref `User`), `merchantCode` (unique), `businessName`, `legalName`, `businessType`, `onboardingStatus` (`pending|submitted|verified|rejected`), `status`, `perTransactionLimit`, `dailyLimit`, `feeBps`, `defaultAccountId` (ref `LedgerAccount`).
3. **Customers (`Customers`)**: `userId` (unique ref `User`), `customerCode` (unique), `phone`, `billingAddress`, `kycStatus`, `walletAccountId` (ref `LedgerAccount`).
4. **PaymentOrders (`PaymentOrders`)**: `orderId` (unique `ORD_...`), `merchantId`, `customerId`, `amount` (integer > 0), `refundedAmount` (integer >= 0), `currency`, `status` (`CREATED|PENDING|PROCESSING|SUCCESS|FAILED|CANCELLED|REFUNDED`), `refundStatus` (`NONE|PARTIAL|FULL`), `statusHistory[]`, `receiptNumber`. Compound indexes on `{merchantId, createdAt}`, `{merchantId, status, createdAt}`.
5. **Transactions (`Transactions`)**: `transactionId` (unique `TXN_...`), `paymentOrderId`, `merchantId`, `customerId`, `type` (`PAYMENT|REFUND`), `status`, `amount`, `feeAmount`, `netMerchantAmount`, `paymentMethod`, `simulationOutcome`, `riskScore`, `riskLevel`, `fraudStatus`, `journalRef`.
6. **LedgerAccounts (`LedgerAccounts`)**: `accountCode` (unique), `name`, `type` (`ASSET|LIABILITY|REVENUE|EXPENSE`), `ownerType` (`PLATFORM|MERCHANT|CUSTOMER|CLEARING`), `ownerId`, `currency`, `allowNegative` (boolean), `cachedBalance` (reconciled cache).
7. **LedgerEntries (`LedgerEntries`)**: `journalRef`, `entryGroupId`, `accountId`, `accountCode`, `paymentOrderId`, `transactionId`, `refundId`, `direction` (`DEBIT|CREDIT`), `amount` (integer > 0), `entryType`, `immutable: true`, `postedAt`. Mongoose pre-hooks reject all `update*` and `delete*` operations.
8. **Refunds (`Refunds`)**: `refundId` (unique `REF_...`), `paymentOrderId`, `transactionId`, `merchantId`, `requestedBy`, `amount`, `refundType` (`FULL|PARTIAL`), `reason`, `status`, `journalRef`.
9. **IdempotencyRecords (`IdempotencyRecords`)**: `key`, `scopeId`, `operation`, `requestHash` (SHA-256), `status` (`IN_PROGRESS|COMPLETED|FAILED`), `responseStatusCode`, `responseBody`, `expiresAt` (24h TTL index). Unique compound index on `{scopeId, operation, key}`.
10. **FraudAlerts (`FraudAlerts`)**: `alertId` (unique `FRD_...`), `transactionId`, `paymentOrderId`, `merchantId`, `riskScore`, `riskLevel`, `triggeredRules[]`, `status`, `decisionLog[]`, `reviewedBy`.
11. **FraudRules (`FraudRules`)**: `code` (unique), `name`, `description`, `enabled`, `weight`, `severity`, `thresholdConfig`.
12. **WebhookEndpoints (`WebhookEndpoints`)**: `merchantId`, `url`, `signingSecretEncrypted` (AES-256-GCM, `select: false`), `secretPreview`, `subscribedEvents[]`, `isActive`.
13. **WebhookEvents (`WebhookEvents`)**: `eventId` (unique `EVT_...`), `endpointId`, `merchantId`, `eventType`, `payload`, `signature`, `status` (`PENDING|DELIVERED|RETRYING|FAILED`), `attemptCount`, `nextRetryAt`, `deliveryAttempts[]`.
14. **ApiKeys (`ApiKeys`)**: `merchantId`, `name`, `keyPrefix`, `keyHash` (unique SHA-256, `select: false`), `scopes[]`, `status` (`ACTIVE|REVOKED`), `lastUsedAt`.
15. **Notifications (`Notifications`)**: `recipientUserId`, `recipientRole`, `merchantId`, `type`, `title`, `message`, `severity`, `isRead`.
16. **AuditLogs (`AuditLogs`)**: `actorId`, `actorRole`, `actorType`, `action`, `resourceType`, `resourceId`, `merchantId`, `ipAddress`, `requestId`, `status`, `details`.
17. **ReconciliationReports (`ReconciliationReports`)**: `reportId` (unique `REC_...`), `runBy`, `periodStart`, `periodEnd`, `totalPaymentsChecked`, `totalRefundsChecked`, `matchedCount`, `discrepancyCount`, `discrepancies[]`, `status`.
