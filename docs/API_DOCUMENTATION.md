# PayShield — API Documentation (`/api/v1`)

Interactive OpenAPI / Swagger UI is served at `/api/v1/docs` (raw spec at `/api/v1/openapi.json`). A Postman-compatible collection is available at [`PayShield.postman_collection.json`](./PayShield.postman_collection.json).

## Response Envelope

**Success:**
```json
{
  "success": true,
  "message": "OK",
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 },
  "requestId": "uuid"
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "INVALID_STATE_TRANSITION",
    "message": "Invalid payment status transition from SUCCESS to CANCELLED",
    "details": {}
  },
  "requestId": "uuid"
}
```

## Authentication Methods
1. **JWT Bearer (`Authorization: Bearer <accessToken>`)** + `httpOnly` `payshield_refresh_token` cookie.
2. **Merchant API Key (`x-api-key: ps_live_...`)** for server-to-server payment & refund endpoints, gated by scopes (`payments:read`, `payments:write`, `refunds:write`, `webhooks:read`).

## Endpoints Reference

### Authentication (`/api/v1/auth`)
- `POST /auth/register` — Register `customer` or `merchant` account
- `POST /auth/login` — Authenticate and receive JWT + refresh cookie (locks after 5 consecutive failures)
- `POST /auth/refresh` — Rotate refresh token cookie and issue new access token
- `POST /auth/logout` — Revoke refresh token and clear cookie
- `POST /auth/forgot-password` — Generate SHA-256 hashed 15m reset token
- `POST /auth/reset-password` — Reset password and invalidate existing sessions
- `GET /auth/me` — Fetch authenticated user + merchant/customer profile
- `PATCH /auth/me` — Update profile fields

### Merchants & Customers
- `GET /merchants/directory` — List active merchants (authenticated)
- `GET /merchants/me` — Merchant profile & live ledger payable balance (`merchant`)
- `PUT /merchants/me/onboarding` — Submit merchant onboarding details (`merchant`)
- `GET /merchants/me/ledger` — Paginated ledger entries for merchant payable account (`merchant`)
- `GET /merchants/me/api-keys` — List API keys (`merchant`)
- `POST /merchants/me/api-keys` — Generate new scoped API key (`merchant`)
- `DELETE /merchants/me/api-keys/:id` — Revoke API key (`merchant`)
- `GET /customers/wallet` — Customer simulated wallet ledger balance (`customer`)
- `POST /customers/wallet/topup` — Fund simulated wallet via balanced journal (`customer`)
- `GET /customers/notifications` — List notifications
- `PATCH /customers/notifications/read-all` — Mark all notifications read

### Payments (`/api/v1/payments`)
- `POST /payments/orders` — Create `PaymentOrder` (supports `Idempotency-Key` header)
- `GET /payments/orders` — List role-scoped payment orders
- `POST /payments/orders/:orderId/process` — Execute simulated payment, fraud evaluation & ledger posting (`Idempotency-Key` supported)
- `POST /payments/orders/:orderId/cancel` — Cancel `CREATED` or `PENDING` order
- `GET /payments/transactions` — Search & filter transactions (`status`, `type`, `riskLevel`, `paymentMethod`, `search`)
- `GET /payments/transactions/:id` — Detailed transaction/order view, receipt, ledger entries, refunds & fraud alerts

### Refunds (`/api/v1/refunds`)
- `GET /refunds` — List role-scoped refunds
- `POST /refunds/:orderId` — Issue full or partial refund with reversing ledger journal (`Idempotency-Key` supported)

### Fraud Detection (`/api/v1/fraud`)
- `GET /fraud/alerts` — List fraud alerts (`merchant`, `admin`)
- `GET /fraud/alerts/:alertId` — Alert detail (`merchant`, `admin`)
- `PATCH /fraud/alerts/:alertId/review` — Record admin decision (`UNDER_REVIEW`, `CONFIRMED_FRAUD`, `FALSE_POSITIVE`, `DISMISSED`) (`admin`)
- `GET /fraud/rules` — List configurable rules (`merchant`, `admin`)
- `PATCH /fraud/rules/:code` — Enable/disable or adjust rule weights/thresholds (`admin`)

### Webhooks (`/api/v1/webhooks`)
- `GET /webhooks/endpoints` — List configured endpoints (`merchant`, `admin`)
- `POST /webhooks/endpoints` — Register endpoint and receive HMAC signing secret (`merchant`)
- `PATCH /webhooks/endpoints/:id` — Update endpoint (`merchant`)
- `DELETE /webhooks/endpoints/:id` — Delete endpoint (`merchant`)
- `POST /webhooks/endpoints/:id/rotate-secret` — Rotate signing secret (`merchant`)
- `POST /webhooks/endpoints/:id/test` — Send test ping (`merchant`)
- `GET /webhooks/events` — List delivery event logs (`merchant`, `admin`)
- `POST /webhooks/events/:eventId/retry` — Manually retry delivery (`merchant`, `admin`)

### Analytics, Reconciliation & Admin
- `GET /analytics?period=daily|weekly|monthly` — Aggregated volume, success rate, methods, fraud & merchant performance
- `POST /reconciliation/run` — Execute payment-to-ledger reconciliation audit (`admin`)
- `GET /reconciliation/reports` — List reconciliation reports (`admin`)
- `GET /admin/users`, `PATCH /admin/users/:id/status` — Manage users (`admin`)
- `GET /admin/merchants`, `PATCH /admin/merchants/:id` — Verify/suspend merchants & adjust limits (`admin`)
- `GET /admin/audit-logs`, `GET /admin/ledger` — Inspect audit trail & platform ledger (`admin`)
