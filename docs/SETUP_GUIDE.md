# PayShield — Setup Guide

## Option A: Docker Compose (Recommended Full Stack)

Includes MongoDB 7.0 configured as replica set `rs0` (auto-initialized via `docker/mongo-init.js`), Redis 7.2, Backend API, and Nginx-served Frontend.

```bash
cp .env.example .env
docker compose up --build -d
```

Seed demo users, merchants, wallets, transactions, and baseline reconciliation:
```bash
docker compose exec backend npm run seed
```

Access:
- Frontend UI: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1/health`
- Swagger OpenAPI Docs: `http://localhost:5000/api/v1/docs`

## Option B: Local Development (Without Docker)

### Prerequisites
- Node.js 20+ (verified on Node v24.22.1)
- MongoDB 6/7 running as a replica set (`mongod --replSet rs0` + `rs.initiate()`) or MongoDB Atlas URI
- Redis 7+ (optional in development — PayShield falls back gracefully to in-memory rate limiting if Redis is offline)

### Installation
```bash
npm --prefix backend install
npm --prefix frontend install
cp .env.example .env
```

### Seed & Run
```bash
npm --prefix backend run seed
npm --prefix backend run dev
npm --prefix frontend run dev
```
