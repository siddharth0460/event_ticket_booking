# Deployment Guide — Event Ticket Booking System

Target stack:
- **Database:** Hosted PostgreSQL (Render Managed PostgreSQL, Neon, Supabase, or RDS)
- **Backend:** Render Web Service (`backend/`)
- **Frontend:** Vercel (`frontend/`)

> Never commit `.env`, `.env.test`, or production credentials. Templates are provided in [backend/.env.example](../backend/.env.example) and [frontend/.env.example](../frontend/.env.example).

---

## 1. Hosted PostgreSQL Setup

1. Provision a PostgreSQL 16+ database (via `render.yaml` Blueprint or another managed Postgres provider).
2. Obtain the connection string (`DATABASE_URL`):
   - **Render internal network:** use the internal connection string when the backend runs in the same Render region.
   - **External connections (migrations from CI/local or Neon/Supabase):** append `?sslmode=require` (or `?sslmode=require&pgbouncer=true` if using a connection pooler).
3. Never use `prisma migrate dev` against production. Only run:
   ```bash
   npx prisma migrate deploy
   ```

---

## 2. Backend Deployment on Render

You can deploy via the root [render.yaml](../render.yaml) Blueprint or configure the Web Service manually:

- **Root Directory:** `backend`
- **Build Command:**
  ```bash
  npm ci --include=dev && npm run build:prod
  ```
  (`npm run build:prod` runs `prisma generate && tsc -p tsconfig.build.json`; `--include=dev` ensures `prisma` and `typescript` are available even if `NODE_ENV=production` is already set.)
- **Start Command:**
  ```bash
  npm run start:prod
  ```
  (`npm run start:prod` runs `prisma migrate deploy && node dist/server.js`.)
- **Health Check Path:** `/api/health/ready`

### Required Backend Environment Variables

| Variable | Example / Production Value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables production trust-proxy defaults and rejects placeholder secrets |
| `PORT` | `5001` | Render injects `PORT` automatically |
| `TRUST_PROXY` | `1` | Preserves real client IP behind Render's proxy for auth rate limiting |
| `DATABASE_URL` | `postgresql://...` | Provided by managed PostgreSQL (`?sslmode=require` if external) |
| `JWT_SECRET` | `<64-hex random string>` | Minimum 32 chars; generate with `openssl rand -hex 32` |
| `JWT_EXPIRES_IN` | `24h` | Access token lifetime |
| `BCRYPT_SALT_ROUNDS` | `12` | Recommended production hashing cost |
| `CORS_ORIGIN` | `https://your-app.vercel.app` | Exact Vercel URL (comma-separated for multiple domains; wildcard `*` is rejected) |

### Optional First-Time Admin Account Seeding

Because public `/api/auth/register` always creates `USER` accounts, create an initial `ADMIN` account in a one-off Render Shell session (do not leave admin credentials stored permanently in environment variables if not needed):

```bash
ADMIN_NAME="System Admin" \
ADMIN_EMAIL="admin@yourdomain.com" \
ADMIN_PASSWORD="StrongUniquePassword123!" \
npm run seed
```

---

## 3. Frontend Deployment on Vercel

Configuration is defined in [frontend/vercel.json](../frontend/vercel.json) with React Router SPA fallback rewrites (`/(.*) -> /index.html`) and security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).

1. Import the repository into Vercel.
2. Set **Root Directory** to `frontend`.
3. Confirm build settings:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Set Frontend Environment Variables in Vercel Project Settings:

| Variable | Value |
| --- | --- |
| `VITE_API_BASE_URL` | `https://<your-render-service>.onrender.com/api` |
| `VITE_APP_NAME` | `EventPass` |

5. Deploy on Vercel, copy the assigned `https://<your-app>.vercel.app` URL, set `CORS_ORIGIN=https://<your-app>.vercel.app` on Render, and redeploy/restart the Render service.

---

## 4. Production Health Checks & Verification Checklist

Verify the live system after both services finish deploying:

1. **Backend Liveness & PostgreSQL Readiness:**
   ```bash
   curl -i https://<your-render-service>.onrender.com/api/health
   curl -i https://<your-render-service>.onrender.com/api/health/ready
   ```
   Expected: `200 OK` with `"database": "connected"`.

2. **CORS Headers:**
   ```bash
   curl -i -H "Origin: https://<your-app>.vercel.app" \
     https://<your-render-service>.onrender.com/api/health
   ```
   Expected: `Access-Control-Allow-Origin: https://<your-app>.vercel.app`.

3. **Frontend & End-to-End Flow:**
   - Open `https://<your-app>.vercel.app` and confirm the home page shows `Connected`.
   - Reload directly on `/events` and `/login` to verify `vercel.json` SPA rewrites do not 404.
   - Register a user, log in, browse events, book tickets, view **My Bookings**, cancel the booking, and confirm seats restore.
   - Sign in as the seeded `ADMIN` user on `/admin` and verify event create/update/add-seats/delete work end to end.

---

## 5. Local Development Parity

Local development remains unchanged:
- Backend: `cd backend && npm run dev` (reads `backend/.env`, `http://localhost:5001`)
- Frontend: `cd frontend && npm run dev` (proxies `/api` to `http://localhost:5001` via [vite.config.ts](../frontend/vite.config.ts))
