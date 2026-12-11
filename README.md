# EventPass — Event Ticket Booking System

A full-stack Event Ticket Booking System built for the Incubyte technical assessment using **React, TypeScript, Vite, Tailwind CSS, Node.js, Express.js, PostgreSQL, Prisma ORM, JWT, bcrypt, and Zod**.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Problem Statement](#2-problem-statement)
3. [Features](#3-features)
4. [Technology Stack](#4-technology-stack)
5. [System Architecture](#5-system-architecture)
6. [Database Design & ER Diagram](#6-database-design--er-diagram)
7. [Project Folder Structure](#7-project-folder-structure)
8. [API Documentation](#8-api-documentation)
9. [Authentication & Authorization Flow](#9-authentication--authorization-flow)
10. [Booking Transaction & Concurrency Control](#10-booking-transaction--concurrency-control)
11. [Prerequisites](#11-prerequisites)
12. [Local Setup & Execution](#12-local-setup--execution)
13. [Test Execution & Coverage Report](#13-test-execution--coverage-report)
14. [Deployment & Links](#14-deployment--links)
15. [Screenshots](#15-screenshots)
16. [Known Limitations](#16-known-limitations)
17. [My AI Usage](#my-ai-usage)

---

## 1. Project Overview

**EventPass** provides a production-oriented ticket booking platform supporting role-based access (`USER` and `ADMIN`), multi-criteria event discovery and pagination, concurrency-safe ticket purchasing with server-side price snapshots, and atomic booking cancellation with seat restoration.

Related architecture and specification documents live under `docs/`:
- [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md)
- [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md)
- [docs/API_DESIGN.md](docs/API_DESIGN.md)
- [docs/INTEGRATION_TEST_PLAN.md](docs/INTEGRATION_TEST_PLAN.md)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

---

## 2. Problem Statement

Event ticketing platforms fail when inventory decrements rely on unsafe read-then-write checks under concurrent load, when users can self-assign elevated roles during signup, or when post-booking price updates mutate historical purchase records. This system solves those challenges by combining:
- Strict Zod request validation (`.strict()` schemas on auth and mutation payloads)
- PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) inside ACID transactions
- Database `CHECK`, `UNIQUE`, and `ON DELETE RESTRICT` constraints enforced directly in SQL migrations
- Role-based backend middleware and React Router route guards

---

## 3. Features

### Authentication & Access Control
- User registration (`POST /api/auth/register`) and login (`POST /api/auth/login`) with `bcrypt` password hashing and signed `HS256` JWT tokens
- Public registration strictly assigns `USER`; `ADMIN` accounts are created only via environment-driven seeding
- Per-IP fixed-window rate limiting on `/api/auth/register` (`10 / 15m`) and `/api/auth/login` (`20 / 15m`)
- Protected and role-gated frontend routes (`ProtectedRoute`, `RoleBasedRoute`) backed by `GET /api/auth/me` session verification

### Event Management & Discovery
- Upcoming event listing and combined multi-filter search by event name, venue, category, date range, price range, sorting, and pagination
- Admin dashboard to create, edit, delete (when no bookings exist), view capacity metrics, and add seats to upcoming events without altering existing bookings

### Ticket Booking & Cancellation
- Interactive quantity selection with live estimated totals and clear sold-out / event-started states
- Server-computed `DECIMAL(10, 2)` total price snapshots preserved independently of subsequent admin price updates
- Concurrency-safe seat reservation preventing negative availability or overselling during simultaneous requests
- Booking history grouped into Confirmed and Cancelled sections with atomic owner-only cancellation and seat restoration prior to event start

---

## 4. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router v7, Axios |
| **Backend** | Node.js, Express 5, TypeScript, Zod 4, JWT (`jsonwebtoken`), `bcrypt`, `helmet`, `cors` |
| **Database** | PostgreSQL, Prisma ORM (`@prisma/client` v6.19.3) |
| **Testing** | Jest 30, Supertest 7, Vitest 3, React Testing Library 16, `@testing-library/user-event`, `jsdom` |
| **Deployment** | Vercel (`frontend/vercel.json`), Render (`render.yaml`), Hosted PostgreSQL |

---

## 5. System Architecture

```mermaid
flowchart LR
    Browser["React SPA (Vite + Tailwind CSS)"]
    Axios["Axios apiClient + Bearer JWT"]
    Express["Express API (/api)"]
    Middleware["helmet + cors + rateLimit + authenticate + requireRole + Zod"]
    Services["Controllers -> Services (Auth, Event, Booking)"]
    Prisma["Prisma Client (ACID Transactions + FOR UPDATE)"]
    Postgres[("PostgreSQL")]

    Browser --> Axios --> Express --> Middleware --> Services --> Prisma --> Postgres
```

The backend cleanly separates HTTP transport (`routes` -> `validators` -> `controllers`) from domain/transaction rules (`services`) and persistence (`config/prisma.ts`), with centralized operational error formatting (`AppError` + `errorHandler.ts`).

---

## 6. Database Design & ER Diagram

Core schema defined in [backend/prisma/schema.prisma](backend/prisma/schema.prisma) and initialized/evolved via [20261210231618_init](backend/prisma/migrations/20261210231618_init/migration.sql) and [20261211193723_add_booking_idempotency_key](backend/prisma/migrations/20261211193723_add_booking_idempotency_key/migration.sql).

### ER Diagram

```mermaid
erDiagram
    USERS {
        uuid id PK
        varchar name "NOT NULL (100)"
        varchar email UK "NOT NULL, UNIQUE (255)"
        varchar password_hash "NOT NULL (255)"
        enum role "Role: USER | ADMIN"
        timestamptz created_at
        timestamptz updated_at
    }

    EVENTS {
        uuid id PK
        varchar event_code UK "NOT NULL, UNIQUE (50)"
        varchar name "NOT NULL (150)"
        varchar venue "NOT NULL (200)"
        enum category "EventCategory"
        text description "NOT NULL"
        timestamptz event_date "NOT NULL"
        decimal ticket_price "DECIMAL(10,2) >= 0"
        int total_seats "INT > 0"
        int available_seats "0 <= available_seats <= total_seats"
        timestamptz created_at
        timestamptz updated_at
    }

    BOOKINGS {
        uuid id PK
        uuid user_id FK "NOT NULL -> users(id)"
        uuid event_id FK "NOT NULL -> events(id)"
        int tickets "INT > 0"
        decimal total_price "DECIMAL(10,2) >= 0"
        enum status "BookingStatus: CONFIRMED | CANCELLED"
        varchar idempotency_key "NULLABLE (128), UNIQUE with user_id"
        timestamptz booked_at
        timestamptz updated_at
    }

    USERS ||--o{ BOOKINGS : "places (1:N, ON DELETE RESTRICT)"
    EVENTS ||--o{ BOOKINGS : "receives (1:N, ON DELETE RESTRICT)"
```

### Key Constraints & Indexes
- **Unique constraints:** `users.email`, `events.event_code`, `bookings(user_id, idempotency_key)` (PostgreSQL treats `NULL` keys as distinct so non-idempotent bookings remain unrestricted)
- **Referential integrity:** `ON DELETE RESTRICT` on `bookings.user_id` and `bookings.event_id` so users or events with bookings cannot be deleted
- **PostgreSQL `CHECK` constraints:**
  - `chk_events_ticket_price_non_negative` (`ticket_price >= 0`)
  - `chk_events_total_seats_positive` (`total_seats > 0`)
  - `chk_events_available_seats_non_negative` (`available_seats >= 0`)
  - `chk_events_available_lte_total` (`available_seats <= total_seats`)
  - `chk_bookings_tickets_positive` (`tickets > 0`)
  - `chk_bookings_total_price_non_negative` (`total_price >= 0`)
- **Indexes:** `events(event_date)`, `events(category, event_date)`, `events(ticket_price)`, `events(venue)`, `events(name)`, `bookings(user_id, booked_at DESC)`, `bookings(event_id, status)`

---

## 7. Project Folder Structure

```text
event_ticket_booking/
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   │   ├── 20261210231618_init/migration.sql
│   │   │   └── 20261211193723_add_booking_idempotency_key/migration.sql
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── src/
│   │   ├── config/          # env.ts (Zod env validation), prisma.ts (singleton client)
│   │   ├── controllers/     # auth, event, booking HTTP handlers
│   │   ├── middleware/      # authenticate, requireRole, validate*, rateLimit, errorHandler, notFound, requestLogger
│   │   ├── routes/          # index.ts, auth.routes.ts, event.routes.ts, booking.routes.ts
│   │   ├── services/        # auth.service.ts, event.service.ts, booking.service.ts
│   │   ├── types/           # api.types.ts, express.d.ts
│   │   ├── utils/           # AppError.ts, jwt.ts, password.ts
│   │   ├── validators/      # auth, event, booking Zod schemas
│   │   ├── app.ts           # Express app configuration (kept separate from server lifecycle)
│   │   └── server.ts        # DB connection check, port listen, graceful shutdown
│   ├── tests/
│   │   ├── integration/     # auth, event, booking, bookingCancellation, database.constraints, health, security.audit
│   │   ├── unit/            # appError, auth.middleware, booking.validator, errorHandler, event.validator, security.unit
│   │   └── utils/           # db.ts (test DB truncation + rate-limit reset), factories.ts
│   ├── .env.example
│   ├── .env.test.example
│   ├── jest.config.cjs
│   ├── package.json
│   ├── tsconfig.json
│   └── tsconfig.build.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── bookings/    # BookingCard.tsx, BookingPanel.tsx
│   │   │   ├── common/      # Badge, Button, ConfirmDialog, EmptyState, ErrorAlert, Input, LoadingSpinner, Modal, Pagination
│   │   │   ├── events/      # AddSeatsModal, EventCard, EventDetailModal, EventFilters, EventFormModal
│   │   │   └── layout/      # Footer, Header, MainLayout
│   │   ├── context/         # AuthContext.tsx
│   │   ├── hooks/           # useAuth.ts, useDebounce.ts
│   │   ├── pages/           # HomePage, LoginPage, RegisterPage, EventsDashboardPage, EventDetailPage, MyBookingsPage, AdminDashboardPage, UnauthorizedPage, NotFoundPage
│   │   ├── routes/          # AppRoutes, ProtectedRoute, RoleBasedRoute
│   │   ├── services/        # apiClient, authService, eventService, bookingService, healthService
│   │   ├── tests/           # App, AuthPages, EventsDashboard, BookingPanel, MyBookingsPage, AdminDashboardPage + testUtils
│   │   ├── types/           # api.types.ts
│   │   ├── utils/           # env, errorParser, formatters, tokenStorage, validators
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vercel.json
│   └── vite.config.ts
├── docs/
│   ├── API_DESIGN.md
│   ├── DATABASE_DESIGN.md
│   ├── DEPLOYMENT.md
│   ├── INTEGRATION_TEST_PLAN.md
│   ├── PROJECT_PLAN.md
│   └── TEST_REPORT.md
├── prompts/                 # Reserved for standalone AI prompt logs
├── screenshots/             # Reserved for UI screenshots
├── .gitignore
├── render.yaml
└── README.md
```

---

## 8. API Documentation

Base prefix: `/api`

| Method | Endpoint | Auth | Role / Ownership | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Public | — | Liveness probe (`{ status: "ok", message }`) |
| `GET` | `/api/health/ready` | Public | — | Database readiness probe (`200` connected / `503` disconnected) |
| `POST` | `/api/auth/register` | Public | — | Register a `USER` account (`.strict()`, rate-limited `10/15m`) |
| `POST` | `/api/auth/login` | Public | — | Authenticate user and issue JWT (rate-limited `20/15m`) |
| `GET` | `/api/auth/me` | Bearer JWT | `USER` / `ADMIN` | Fetch current user profile |
| `GET` | `/api/events` | Bearer JWT | `USER` / `ADMIN` | List paginated upcoming events (`sortBy`, `sortOrder`, `page`, `limit`) |
| `GET` | `/api/events/search` | Bearer JWT | `USER` / `ADMIN` | Search upcoming events (`name`/`q`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`, pagination/sorting) |
| `GET` | `/api/events/:id` | Bearer JWT | `USER` / `ADMIN` | Fetch single event details by UUID |
| `POST` | `/api/events` | Bearer JWT | `ADMIN` | Create an event |
| `PUT` | `/api/events/:id` | Bearer JWT | `ADMIN` | Update event details / adjust capacity |
| `DELETE` | `/api/events/:id` | Bearer JWT | `ADMIN` | Delete an event (rejected with `409` if bookings exist) |
| `POST` | `/api/events/:id/add-seats` | Bearer JWT | `ADMIN` | Increment `totalSeats` and `availableSeats` for an upcoming event |
| `POST` | `/api/events/:id/book` | Bearer JWT | `USER` / `ADMIN` | Book `tickets` (`>= 1` integer) for an upcoming event; supports optional `Idempotency-Key` header (`201` created / `200` + `Idempotency-Replayed: true`) and `503 LOCK_TIMEOUT` |
| `GET` | `/api/bookings/me` | Bearer JWT | Owner | List paginated authenticated user's bookings (`status`, `page`, `limit`) with event metadata & exact monetary fields |
| `POST` | `/api/bookings/:id/cancel` | Bearer JWT | Owner only | Cancel a `CONFIRMED` booking before event start & restore seats |

Standard success payloads return `{ "success": true, "data": ... }` (plus `"meta"` on paginated event and booking queries). Errors return `{ "success": false, "error": { "code", "message", "details"? } }`. Booking DTOs include `totalPrice`, exact decimal string `totalPriceDecimal`, and integer `totalPriceCents`.

---

## 9. Authentication & Authorization Flow

1. **Registration:** [auth.validator.ts](backend/src/validators/auth.validator.ts) validates `name` (`2–100`), normalized `email`, and `password` (`8–72` chars, max `72` UTF-8 bytes to prevent bcrypt silent truncation, at least 1 letter and 1 number) using `.strict()` so an injected `role` field is rejected with `400`. [auth.service.ts](backend/src/services/auth.service.ts) always sets `role: Role.USER` and hashes the password with `bcrypt`.
2. **Login:** Password verification runs with `bcrypt.compare`; unknown emails still execute a dummy `bcrypt.compare` against a constant hash to mitigate timing-based user enumeration.
3. **JWT Signing & Middleware:** [jwt.ts](backend/src/utils/jwt.ts) pins `HS256` during both signing (`signAuthToken`) and verification (`verifyAuthToken`). [auth.middleware.ts](backend/src/middleware/auth.middleware.ts) parses `Authorization: Bearer <token>`, sets `req.user = { id, role }`, and maps failures to generic `401 UnauthorizedError`. [role.middleware.ts](backend/src/middleware/role.middleware.ts) (`requireRole("ADMIN")`) returns `403` for non-admin users.
4. **Frontend Session Handling:** [AuthContext.tsx](frontend/src/context/AuthContext.tsx) stores the JWT in `sessionStorage`, checks client-side `exp` on mount, hydrates authoritative user state from `GET /api/auth/me`, clears sessions on `401` (`auth:unauthorized` event in [apiClient.ts](frontend/src/services/apiClient.ts)), and guards `/bookings` and `/admin` routes.

---

## 10. Booking Transaction & Concurrency Control

Both booking creation and cancellation execute inside `runBookingTransaction` (`prisma.$transaction` with `SELECT set_config('lock_timeout', '3000ms', true)`, `maxWait: 5000`, `timeout: 10000`) in [booking.service.ts](backend/src/services/booking.service.ts):

### Ticket Booking (`POST /api/events/:id/book`)
1. **Idempotency pre-check & race recovery:** If an optional `Idempotency-Key` header is sent (also generated per attempt in [BookingPanel.tsx](frontend/src/components/bookings/BookingPanel.tsx)), `(userId, idempotencyKey)` is checked before and inside the transaction (plus `P2002` unique-constraint recovery). Matching retries return `200 OK` with `Idempotency-Replayed: true` without double-booking; mismatched payloads (`eventId` or `tickets`) fail with `409 Conflict`.
2. Confirms the authenticated `userId` exists in `users` (`401` if orphaned).
3. Executes a single-statement conditional atomic `UPDATE ... RETURNING` on `events` so row locks are held only for the seat decrement + booking insert (no multi-round-trip `SELECT ... FOR UPDATE` hold):
   ```sql
   UPDATE events
   SET available_seats = available_seats - $1::integer, updated_at = NOW()
   WHERE id = $2::uuid
     AND event_date > NOW()
     AND available_seats >= $1::integer
     AND (ticket_price * $1::integer) <= $3::numeric(10, 2)
   RETURNING id, ticket_price
   ```
4. If `0` rows match, a non-locking diagnostic lookup disambiguates nonexistent events (`404`), started/past events evaluated against PostgreSQL `NOW()` (`400`), insufficient seats (`409`), and totals exceeding `DECIMAL(10, 2)` (`99,999,999.99`, `400`). If lock contention exceeds `lock_timeout` (PostgreSQL `55P03`), the transaction fails fast with `503 LOCK_TIMEOUT`.
5. Computes `totalPrice = ticket_price * tickets` as a `Prisma.Decimal` snapshot and serializes `totalPrice`, exact `totalPriceDecimal` (`"149.97"`), and integer `totalPriceCents` (`14997`).

### Concurrent Requests & Cancellation (`POST /api/bookings/:id/cancel`)
- When simultaneous booking requests arrive for the same event (verified in `booking.test.ts` with 10 concurrent users requesting 2 tickets each on a 5-seat event), PostgreSQL serializes row updates cleanly: transactions commit sequentially, exactly 2 succeed, 8 receive `409 Conflict`, and 1 seat remains without ever going negative.
- For cancellation, `cancelUserBooking` runs inside `runBookingTransaction` (`lock_timeout` protected), locks `bookings` first (`FOR UPDATE`), checks ownership (`403` if `booking.user_id !== userId`) and `CONFIRMED` status (`409` if already cancelled), then locks `events` (`FOR UPDATE`) and validates `event_date > NOW()` before setting `status = CANCELLED` and incrementing `availableSeats`. Concurrent duplicate cancellations serialize cleanly so seats are restored at most once.

---

## 11. Prerequisites

- **Node.js** `>= 20` and **npm**
- **PostgreSQL** `>= 15` (running locally for development and integration testing)

---

## 12. Local Setup & Execution

### 12.1 PostgreSQL Setup

Create a development database and a dedicated test database (required because test cleanup guards refuse to run if `DATABASE_URL` does not contain `"test"`):

```bash
createdb event_booking
createdb event_booking_test
```

*(If your local PostgreSQL setup requires a user flag, pass `-U postgres` or create the databases via `psql`.)*

### 12.2 Environment Variable Configuration

Create backend development and test environment files from the committed templates:

```bash
cp backend/.env.example backend/.env
cp backend/.env.test.example backend/.env.test
cp frontend/.env.example frontend/.env
```

Update `DATABASE_URL`, `JWT_SECRET` (at least 32 characters), and seed admin credentials in `backend/.env` and `backend/.env.test`. Key variables:
- **Backend (`backend/.env`):** `NODE_ENV`, `PORT` (`5001`), `TRUST_PROXY`, `CORS_ORIGIN` (`http://localhost:5173`), `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
- **Frontend (`frontend/.env`):** `VITE_API_BASE_URL` (`/api` in local dev via Vite proxy), `VITE_APP_NAME` (`EventPass`).

### 12.3 Backend Installation, Migrations, Seeding & Execution

```bash
cd backend
npm install
npx prisma migrate dev
npx prisma generate
npm run seed
npm run dev
```

Verify backend connectivity:
```bash
curl http://localhost:5001/api/health/ready
```

For production builds locally:
```bash
npm run build:prod
npm run start:prod   # Runs `prisma migrate deploy && node dist/server.js`
```

### 12.4 Frontend Installation & Execution

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` (Vite proxies `/api` requests to `http://localhost:5001` via [frontend/vite.config.ts](frontend/vite.config.ts)).

---

## 13. Test Execution & Coverage Report

### Running Tests

Apply Prisma migrations to the test database first, then run unit, integration, and coverage suites:

```bash
# Backend unit + real PostgreSQL integration tests (runs with NODE_ENV=test and backend/.env.test)
cd backend
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/event_booking_test?schema=public" npx prisma migrate deploy
npm test                 # Run all suites (--runInBand)
npm run test:unit        # Run unit tests only
npm run test:integration # Run integration & concurrency tests only
npm run test:coverage    # Generate Jest coverage report

# Frontend Vitest + React Testing Library suite (jsdom)
cd ../frontend
npm test                 # Run Vitest suite
npm run test:coverage    # Generate v8 coverage report
```

### Latest Verified Test & Coverage Results

Full suite breakdown, commands, and per-file counts are documented in [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

| Suite | Command | Suites / Files | Tests Passed | Failed | Skipped | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Backend** | `npm run test:coverage -- --verbose` | 13 / 13 | 98 / 98 | 0 | 0 | 92.7% | 75% | 97.95% | 92.5% |
| **Frontend** | `npm run test:coverage` | 7 / 7 | 56 / 56 | 0 | 0 | 92.32% | 86.89% | 85.44% | 92.32% |
| **Combined** | — | **20 / 20** | **154 / 154** | **0** | **0** | — | — | — | — |

Both `npm run typecheck` (`tsc --noEmit`) and production builds (`backend`: `npm run build:prod`; `frontend`: `npm run build`) pass with `0` errors.

---

## 14. Deployment & Links

Deployment configurations are included for Render (`render.yaml`), Vercel (`frontend/vercel.json`), and hosted PostgreSQL; full instructions live in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

- **Live Frontend URL:** [https://event-ticket-booking-ochre.vercel.app](https://event-ticket-booking-ochre.vercel.app)
- **Live Backend API URL:** [https://event-booking-api-tt6r.onrender.com/api/health/ready](https://event-booking-api-tt6r.onrender.com/api/health/ready) (API base path: `/api`)

---

## 15. Screenshots

### 1. Registration
![Registration Page](screenshots/01-register.png)

### 2. Sign In
![Sign In Page](screenshots/02-login.png)

### 3. Events Dashboard
![Events Dashboard](screenshots/03-events-dashboard.png)

### 4. Event Details & Ticket Booking
![Event Details and Ticket Booking](screenshots/04-booking-panel.png)

### 5. My Bookings & Cancellation
![My Bookings Page](screenshots/05-my-bookings.png)

### 6. Admin Event Dashboard
![Admin Event Dashboard](screenshots/06-admin-dashboard.png)

---

## 16. Known Limitations

1. **Simulated Browser in Frontend Tests:** Frontend tests run in `jsdom` with mocked Axios services (`apiClient` / `authService` spies); no browser-based Playwright/Cypress E2E suite is configured yet.
2. **Stateless JWT Revocation Window & Browser Storage:** JWTs are stored client-side in `sessionStorage` and trusted until `exp` without a server-side token blocklist or `HttpOnly` refresh-cookie rotation.
3. **In-Memory Rate Limiter Scope:** The rate limiter in [rateLimit.middleware.ts](backend/src/middleware/rateLimit.middleware.ts) stores counters in Node process memory, which works for single-instance deployments (e.g., a single Render web service) but would require Redis-backed storage for multi-instance horizontal scaling.
4. **Prisma Tooling Transitive Advisories:** `npm audit --omit=dev` in `backend/` reports 4 high-severity transitive advisories (`deepmerge-ts`, `effect`) inside `prisma@6.19.3` tooling; resolving them requires a breaking major upgrade to Prisma 7 (`frontend/` has `0` vulnerabilities).

---

# My AI Usage

### AI Tools Used
- **Antigravity (IDE Agentic AI Assistant / Gemini):** Used directly inside the workspace across planning, database modeling, TDD backend/frontend implementation, security auditing, UI polish, and deployment preparation.
- **GitHub Copilot & ChatGPT:** Not used in this recorded repository workflow; all AI-assisted tasks in this project were executed through the IDE's Antigravity coding assistant, with raw prompt/session materials designated for `prompts/`.

### How AI Assisted Across the Lifecycle
- **Architecture & Database Design:** Drafted the modular backend/frontend layering, Mermaid system/ER diagrams, REST API contracts, and PostgreSQL schema invariants (`CHECK` constraints, `DECIMAL(10, 2)` monetary types, `ON DELETE RESTRICT` foreign keys, and query indexes) documented in `docs/`.
- **Test Generation & TDD Workflow:** Structured RED → GREEN → REFACTOR test suites first—covering Jest unit/integration tests, real PostgreSQL constraint checks, multi-request concurrency booking/cancellation tests, security regression tests (JWT `alg` pinning, auth `429` throttling, CORS allowlist, decimal overflow bounds), and React Testing Library/Vitest component tests.
- **Debugging & Root-Cause Analysis:** Diagnosed and fixed root causes surfaced during test runs and integration, including:
  - Resolving `PrismaClientKnownRequestError` handling vs TypeScript/ESM test mocking constraints (`jest.spyOn` on non-configurable module namespace exports vs `prisma.$queryRaw`).
  - Debouncing `minPrice`/`maxPrice` inputs in `EventsDashboardPage.tsx` after integration testing showed intermediate keystrokes firing premature search queries.
  - Fixing test-router `MemoryRouterProps["initialEntries"]` typing in `testUtils.tsx` and handling `401` UX consistently on unauthenticated `/events` and `/events/:id` views.

### How I Reviewed and Modified AI-Generated Code
- Verified every endpoint route order (e.g., `/events/search` registered before `/events/:id` in `event.routes.ts`), transaction lock ordering (`bookings` -> `events` in `cancelUserBooking` to avoid deadlocks), and `.strict()` Zod schemas against public role escalation.
- Hardened AI-generated code through a dedicated security & code quality audit (adding per-IP rate limiting, `HS256` algorithm pinning, 72-byte bcrypt length validation, capacity/money overflow guards, CORS wildcard rejection, open-redirect path sanitization, and production placeholder-secret checks).
- Refined AI-generated UI components for WCAG AA text contrast, mobile viewport grids/scrolling, keyboard `Escape` dismissal via a shared `Modal` component, and explicit `"Skip to main content"` navigation without altering core business behavior.
- Re-ran `npm run typecheck`, production builds, Jest integration tests against real PostgreSQL, and Vitest suites after every change rather than accepting generated output blindly.

### Reflection on AI Impact on Workflow
- **What worked well:** Rapidly scaffolding repetitive boilerplate (Zod schemas, TypeScript DTOs, test factories, Tailwind modal/form layouts) and systematically catching edge cases (race conditions, overflow limits, contrast gaps) freed time to verify transactional safety and integration behavior.
- **Where human verification mattered:** Design docs (`docs/API_DESIGN.md`) and implemented endpoints diverged slightly across iterations, and early mock-free integration/typecheck runs revealed real issues (`Prisma` constraints, debounced price filters, `swc/jest` spy rules) that only direct execution against TypeScript and PostgreSQL caught. Treating AI output as a draft subject to strict tests and code review kept quality high.
