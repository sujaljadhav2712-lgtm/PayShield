# PayShield — Environment Variables Reference

Copy `.env.example` to `.env` before running the application. Never commit `.env` to source control.

| Variable | Default | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` | Runtime mode (`development`, `test`, `production`) |
| `PORT` | `5000` | Express HTTP + Socket.IO server port |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |
| `API_PREFIX` | `/api/v1` | REST API route prefix |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/payshield?replicaSet=rs0` | MongoDB connection URI (replica set required for ACID transactions) |
| `REDIS_URL` | `redis://127.0.0.1:6379` | Redis connection URL |
| `REDIS_ENABLED` | `true` | Set `false` to skip Redis connection and use in-memory fallbacks |
| `JWT_ACCESS_SECRET` | dev fallback | Secret key for signing 15m JWT access tokens |
| `JWT_REFRESH_SECRET` | dev fallback | Secret key for signing 7d refresh cookies |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | Refresh token lifetime |
| `WEBHOOK_ENCRYPTION_KEY` | 64-hex dev key | 32-byte hex key for AES-256-GCM encryption of webhook secrets |
| `PLATFORM_FEE_BPS` | `200` | Default gateway fee in basis points (`200` = `2.00%`) |
| `DEFAULT_CURRENCY` | `USD` | Default ISO currency code |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate limiter window in ms (15 minutes) |
| `RATE_LIMIT_MAX_REQUESTS` | `300` | Max general API requests per window |
| `AUTH_RATE_LIMIT_MAX_REQUESTS` | `20` | Max auth requests per window |
| `WEBHOOK_TIMEOUT_MS` | `5000` | Outbound webhook HTTP request timeout |
| `WEBHOOK_MAX_ATTEMPTS` | `5` | Maximum webhook delivery attempts before `FAILED` |
| `WEBHOOK_WORKER_ENABLED` | `true` | Enables background polling retry worker |
| `VITE_API_BASE_URL` | `http://localhost:5000/api/v1` | Frontend Axios base URL |
| `VITE_SOCKET_URL` | `http://localhost:5000` | Frontend Socket.IO server URL |
