# Full-Stack Integration Test Plan & Verification Report

> **Branch:** `feature/fullstack-integration`  
> **Stack:** React + TypeScript + Vite + Tailwind CSS + Axios + React Router | Express 5 + TypeScript + Prisma + PostgreSQL + JWT + Zod

---

## 1. Integration Checklist & Findings

| # | Area | Status | Notes & Mismatches Resolved |
|---|---|---|---|
| **1** | **Frontend API Base URL** | Verified | `frontend/.env` sets `VITE_API_BASE_URL=/api`, proxied by [vite.config.ts](../frontend/vite.config.ts) to `http://localhost:5001`. |
| **2** | **Backend CORS** | Verified | `backend/.env` sets `CORS_ORIGIN=http://localhost:5173`; [app.ts](../backend/src/app.ts) enables `cors({ origin, credentials: true, exposedHeaders: ["Idempotency-Replayed"] })`. Verified via live `OPTIONS` preflight check. |
| **3** | **Request / Response Contracts** | Unified | Consolidated split `eventService.ts` and `bookingService.ts` across feature branches into unified services in [eventService.ts](../frontend/src/services/eventService.ts) and [bookingService.ts](../frontend/src/services/bookingService.ts) matching all backend DTOs. |
| **4** | **Authentication Handling** | Unified | Fixed `localStorage` vs `sessionStorage` token storage mismatch between `my-bookings`/`admin-dashboard` tests and `tokenStorage.ts`. JWT is stored in `sessionStorage`, checked for `exp` expiry, attached as `Bearer <token>`, and refreshed via `GET /api/auth/me`. |
| **5** | **API Error Handling** | Verified | Backend [errorHandler.ts](../backend/src/middleware/errorHandler.ts) emits `{ success: false, error: { code, message, details? } }`; Frontend [errorParser.ts](../frontend/src/utils/errorParser.ts) extracts field details and messages cleanly into `<ErrorAlert />`. |
| **6** | **Environment Variables** | Verified | `backend/.env`, `backend/.env.test`, `frontend/.env`, `.env.example`, and `.env.test.example` aligned (`PORT=5001`, `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `VITE_API_BASE_URL`). |
| **7** | **Date & Timezone Consistency** | Verified | PostgreSQL stores `TIMESTAMPTZ` (UTC); backend compares `event_date <= NOW()` inside DB transactions; frontend converts `datetime-local` inputs and date-range filters to UTC ISO 8601 strings and renders local display dates via `Intl.DateTimeFormat`. |
| **8** | **Decimal Price Handling** | Verified | PostgreSQL uses `DECIMAL(10, 2)`; backend uses `Prisma.Decimal` exact multiplication (`unitPrice.mul(tickets)`) and serializes `totalPrice`, `totalPriceDecimal`, and `totalPriceCents`; frontend previews estimated totals in integer cents and formats exact minor units (`totalPriceCents`). |
| **9** | **Loading & Empty States** | Verified | All pages (`HomePage`, `EventsDashboardPage`, `EventDetailPage`, `MyBookingsPage`, `AdminDashboardPage`) render `<LoadingSpinner />`, `<ErrorAlert />`, and `<EmptyState />`. |
| **10** | **Authorization Behavior** | Verified (Note below) | Backend enforces `authenticate` + `requireRole("ADMIN")` and strict booking-owner checks (`403` for non-owners including Admins on `POST /api/bookings/:id/cancel`). Frontend uses `ProtectedRoute` + `RoleBasedRoute`. |

### Known Architectural Note (Remaining UX Consideration)
- **Public vs. Authenticated Event Browsing:** Backend [event.routes.ts](../backend/src/routes/event.routes.ts) enforces `eventRouter.use(authenticate)` on `GET /api/events`, `GET /api/events/search`, and `GET /api/events/:id` (matching the Event Management specification), whereas [AppRoutes.tsx](../frontend/src/routes/AppRoutes.tsx) leaves `/events` accessible so unauthenticated visitors see the navigation route. When unauthenticated visitors open `/events`, [EventsDashboardPage.tsx](../frontend/src/pages/EventsDashboardPage.tsx) now displays the `401` error alongside a **"Sign In to Browse Events"** button linking directly to `/login`—preserving the backend contract without silent changes.

---

## 2. End-to-End Integration Test Plan

| ID | Flow | Steps | Expected Result |
|---|---|---|---|
| **E2E-01** | **Health & CORS** | Load `/`, inspect `GET /api/health` and `OPTIONS` preflight from `http://localhost:5173`. | `200 OK`, `Connected` badge on Home, `Access-Control-Allow-Origin: http://localhost:5173`. |
| **E2E-02** | **Role Escalation Prevention** | Submit `POST /api/auth/register` with `role: "ADMIN"`. | `400 VALIDATION_ERROR` (strict Zod schema); standard UI registration assigns `USER` only. |
| **E2E-03** | **Register, Login & Session Hydration** | Register via `/register`, reload tab, verify `/bookings` and Header. | `201 Created`, JWT in `sessionStorage`, `GET /api/auth/me` restores user and `USER` badge. |
| **E2E-04** | **RBAC Protection** | Log in as `USER`, attempt `/admin` and `POST /api/events`. | UI redirects to `/unauthorized` (`Access Denied`); API returns `403 Forbidden`. |
| **E2E-05** | **Admin Event Lifecycle** | Log in as seeded `ADMIN`, create event, edit price/details, view modal, add seats (`+5`). | `201` -> `200`, `availableSeats` and `totalSeats` update atomically, table refreshes. |
| **E2E-06** | **Events Dashboard Search & Filters** | Search by name, venue, category, date range, price range, sort, paginate, reset. | `GET /api/events/search` returns matching upcoming events; past events excluded; sold-out disabled. |
| **E2E-07** | **Ticket Booking & Price Snapshot** | User books `3` tickets on `/events/:id`; Admin later increases `ticketPrice`. | `201 CONFIRMED`, `availableSeats` decrements by `3`, `totalPrice` stays locked at original purchase price. |
| **E2E-08** | **Concurrency Safety** | 10 simultaneous users book `2` tickets each on a 5-seat event. | Exactly `2` succeed (`201`), `8` fail (`409`), `1` seat left, `availableSeats >= 0`. |
| **E2E-09** | **Booking History & Cancellation** | User views `/bookings`, cancels confirmed booking via confirmation dialog, retries cancel. | Booking moves to **Cancelled**, `availableSeats` restores by `3`, duplicate cancel returns `409`, non-owner/Admin cancel returns `403`. |
| **E2E-10** | **Event Delete Integrity** | Admin attempts deleting event with bookings vs clean event. | Event with bookings blocked (`409 Conflict`); clean event deleted (`200 OK`). |
| **E2E-11** | **Idempotent Booking Retries & Lock Timeout** | Retry `POST /api/events/:id/book` with same `Idempotency-Key` (or mismatched payload); hold row lock past `lock_timeout`. | Matching retry returns `200` + `Idempotency-Replayed: true` with single seat decrement; mismatched payload returns `409`; contended lock fails fast with `503 LOCK_TIMEOUT`. |
| **E2E-12** | **Paginated Booking History** | Request `GET /api/bookings/me?page=1&limit=2&status=CONFIRMED` and page through `/bookings`. | Returns paginated `data` + `meta` (`page`, `limit`, `total`, `totalPages`) and renders `Pagination` controls on `MyBookingsPage`. |
