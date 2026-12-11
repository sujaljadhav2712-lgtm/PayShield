# PayShield — Security Architecture

## 1. Authentication & Session Hardening
- **Password Hashing:** `bcryptjs` with cost factor `12`; `passwordHash` is `select: false` and stripped in `toJSON`.
- **JWT Access + Refresh Cookie:** Short-lived access tokens (`15m`) are carried in memory/Bearer header; refresh tokens (`7d`) are stored in `httpOnly`, `sameSite=lax` cookies (`secure` in production) and **SHA-256 hashed** inside `User.refreshTokens`.
- **Refresh Token Rotation & Reuse Detection:** Every `/auth/refresh` rotates the token and invalidates the prior hash. Reuse of a revoked token clears the user's refresh token family.
- **Brute-Force Lockout:** After 5 consecutive failed logins, `User.lockUntil` is set for 15 minutes (`HTTP 423 ACCOUNT_LOCKED`).

## 2. Authorization & Tenant Isolation
- Backend RBAC (`requireRole`) guards every privileged endpoint regardless of frontend navigation.
- Merchants can only query, process, refund, or manage API keys/webhooks belonging to their `merchantId`. Customers can only inspect/process their own orders.
- Socket.IO handshakes verify the JWT access token before joining isolated `user:<id>`, `merchant:<id>`, or `admins` rooms.

## 3. API Keys & Webhook Secrets
- **API Keys:** Generated as `ps_live_<random>`, stored only as `SHA-256(rawKey)` (`select: false`), scoped by permissions (`payments:read`, `payments:write`, `refunds:write`, `webhooks:read`), and revocable.
- **Webhook Signing Secrets:** Encrypted at rest with **AES-256-GCM** using `WEBHOOK_ENCRYPTION_KEY`. Outbound webhooks include `X-PayShield-Timestamp` and `X-PayShield-Signature: t=<ts>,v1=<HMAC-SHA256(secret, ts + "." + payload)>`, verified with constant-time `crypto.timingSafeEqual`.

## 4. Input & Transport Protection
- `helmet()` secure HTTP headers, strict `cors` allowlist, `100kb` JSON body limit.
- `zod` schema validation on every mutating endpoint.
- Custom recursive `sanitizeInput` middleware strips keys starting with `$` or containing `.` to mitigate NoSQL operator injection.
- `express-rate-limit` backed by `rate-limit-redis` (with automatic memory store fallback when Redis is absent), enforcing stricter limits on `/auth/*` endpoints.
- Structured logging automatically redacts `password`, `token`, `secret`, `apiKey`, and `authorization` fields.
