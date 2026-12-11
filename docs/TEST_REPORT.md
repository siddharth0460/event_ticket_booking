# Test Report — Event Ticket Booking System

- **Date of Execution:** 2026-12-12
- **Branch:** `main`
- **Databases / Runtimes:** PostgreSQL (`event_booking_test` for real database & concurrency integration tests), Node.js (`--runInBand`), Vitest + `jsdom`

---

## 1. Executive Summary

| Package | Command | Framework | Suites / Files | Passed | Failed | Skipped | Pending | Duration |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Backend** | `npm run test:coverage -- --verbose` | Jest 30 + Supertest 7 | 13 / 13 | **98** | 0 | 0 | 0 | 4.709 s |
| **Frontend** | `npm run test:coverage` | Vitest 3 + React Testing Library 16 (`jsdom`) | 7 / 7 | **56** | 0 | 0 | 0 | 4.11 s |
| **Combined** | — | — | **20 / 20** | **154** | **0** | **0** | **0** | — |

Static TypeScript & production build verification also passed cleanly on both packages (`0` errors):
- Backend: `cd backend && npm run typecheck && npm run build:prod`
- Frontend: `cd frontend && npm run typecheck && npm run build` (`vite build` in `760ms`)

---

## 2. Backend Test Suite & Coverage

- **Command:** `cd backend && npm run test:coverage -- --verbose`
- **Framework:** Jest (`@swc/jest`), Supertest, Prisma Client against PostgreSQL (`event_booking_test`, truncated cleanly between tests via `resetDatabase()`).

### Suites & Test Counts (`98 / 98` Passed)

| Category | Test Suite | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| Integration | [tests/integration/event.test.ts](../backend/tests/integration/event.test.ts) | 19 | 0 | 0 |
| Integration | [tests/integration/booking.test.ts](../backend/tests/integration/booking.test.ts) | 18 | 0 | 0 |
| Integration | [tests/integration/auth.test.ts](../backend/tests/integration/auth.test.ts) | 14 | 0 | 0 |
| Integration | [tests/integration/bookingCancellation.test.ts](../backend/tests/integration/bookingCancellation.test.ts) | 11 | 0 | 0 |
| Integration | [tests/integration/security.audit.test.ts](../backend/tests/integration/security.audit.test.ts) | 6 | 0 | 0 |
| Integration | [tests/integration/database.constraints.test.ts](../backend/tests/integration/database.constraints.test.ts) | 4 | 0 | 0 |
| Integration | [tests/integration/health.test.ts](../backend/tests/integration/health.test.ts) | 3 | 0 | 0 |
| Unit | [tests/unit/auth.middleware.test.ts](../backend/tests/unit/auth.middleware.test.ts) | 6 | 0 | 0 |
| Unit | [tests/unit/event.validator.test.ts](../backend/tests/unit/event.validator.test.ts) | 5 | 0 | 0 |
| Unit | [tests/unit/booking.validator.test.ts](../backend/tests/unit/booking.validator.test.ts) | 4 | 0 | 0 |
| Unit | [tests/unit/errorHandler.test.ts](../backend/tests/unit/errorHandler.test.ts) | 4 | 0 | 0 |
| Unit | [tests/unit/security.unit.test.ts](../backend/tests/unit/security.unit.test.ts) | 3 | 0 | 0 |
| Unit | [tests/unit/appError.test.ts](../backend/tests/unit/appError.test.ts) | 1 | 0 | 0 |
| **Total** | **13 suites** | **98** | **0** | **0** |

### Backend Code Coverage (`All files`)

*(Configured in [backend/jest.config.cjs](../backend/jest.config.cjs); excludes `src/server.ts` bootstrap and `src/types/**/*.ts`.)*

| Statements | Branches | Functions | Lines |
| --- | --- | --- | --- |
| **92.7%** | **75%** | **97.95%** | **92.5%** |

---

## 3. Frontend Test Suite & Coverage

- **Command:** `cd frontend && npm run test:coverage`
- **Framework:** Vitest 3 (`@vitest/coverage-v8`), React Testing Library 16, `@testing-library/user-event`, `jsdom`.

### Files & Test Counts (`56 / 56` Passed)

| Test File | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| [src/tests/AuthPages.test.tsx](../frontend/src/tests/AuthPages.test.tsx) | 12 | 0 | 0 |
| [src/tests/EventsDashboard.test.tsx](../frontend/src/tests/EventsDashboard.test.tsx) | 11 | 0 | 0 |
| [src/tests/AdminDashboardPage.test.tsx](../frontend/src/tests/AdminDashboardPage.test.tsx) | 8 | 0 | 0 |
| [src/tests/BookingPanel.test.tsx](../frontend/src/tests/BookingPanel.test.tsx) | 7 | 0 | 0 |
| [src/tests/MyBookingsPage.test.tsx](../frontend/src/tests/MyBookingsPage.test.tsx) | 7 | 0 | 0 |
| [src/tests/App.test.tsx](../frontend/src/tests/App.test.tsx) | 6 | 0 | 0 |
| [src/tests/EventCard.test.tsx](../frontend/src/tests/EventCard.test.tsx) | 5 | 0 | 0 |
| **Total (7 files)** | **56** | **0** | **0** |

### Frontend Code Coverage (`All files`)

*(Configured in [frontend/vite.config.ts](../frontend/vite.config.ts); excludes `src/main.tsx` and `src/tests/**`.)*

| Statements | Branches | Functions | Lines |
| --- | --- | --- | --- |
| **92.32%** | **86.89%** | **85.44%** | **92.32%** |

---

## 4. Key Scenarios Verified

- **Authentication & Security:** User registration (`USER` forced, `.strict()` rejects `role: "ADMIN"`), duplicate email rejection, `bcrypt` hashing + `72`-byte limit, `HS256` JWT signing/pinning (`alg: "none"` and `HS384` rejected), per-IP `429` rate limiting on `/auth/register` & `/auth/login`, explicit CORS allowlist, open-redirect path sanitization, and production placeholder secret rejection.
- **Event Management & Seat Addition:** `ADMIN`-only create/update/delete/add-seats (`403` for `USER`, `401` unauthenticated), duplicate `eventCode` `409`, multi-filter search (`name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`) with pagination & sorting, delete blocked when bookings exist (`409`), and `POST /api/events/:id/add-seats` accepting both PDF `{ "seats": 50 }` and `{ "additionalSeats": 50 }` while rejecting missing/invalid/conflicting counts and past events.
- **Ticket Booking & Cancellation:** Positive integer quantity enforcement, rejection of past/started events, `DECIMAL(10, 2)` total price calculation + exact monetary DTO fields (`totalPriceDecimal`, `totalPriceCents`) & post-update price snapshot preservation, single-statement conditional atomic seat decrement with `lock_timeout` (`503 LOCK_TIMEOUT`), idempotent booking retries (`Idempotency-Key` -> `200` + `Idempotency-Replayed: true`, `409` on payload mismatch, `P2002` race recovery), rollback on mid-transaction failure, real PostgreSQL concurrency test (10 concurrent users requesting 2 tickets each on a 5-seat event -> 2 succeed, 8 fail, 1 seat left), paginated `GET /api/bookings/me` (`status`, `page`, `limit`), owner-only cancellation prior to event start, atomic seat restoration, and concurrent cancellation serialization.
- **Frontend & Restrictions:** Registration/login validation, `ProtectedRoute` & `RoleBasedRoute` guards, debounced search & range checks, `EventCard` disabled states (`isSoldOut || hasStarted`, including exact timestamp boundary), `BookingPanel` live calculation, `Idempotency-Key` retry reuse on network errors, & conflict refresh, `MyBookingsPage` separation, multi-page `Pagination`, exact cents formatting, + confirmation modal, and `AdminDashboardPage` CRUD & add-seats modals.

---

## 5. Known Limitations & Unmeasured Scope

1. Frontend tests run inside `jsdom` with mocked Axios (`apiClient` / `authService` spies); no browser-level Playwright/Cypress E2E suite is configured.
2. `backend/src/server.ts` entrypoint startup/shutdown wiring and `frontend/src/main.tsx` are excluded from Jest/Vitest coverage collection.
3. CSS visual layout and physical breakpoint rendering are verified via Tailwind responsive classes and `jsdom` rather than headless pixel-diff assertions.

---

## 6. Overall Result

**PASS** — All **20 suites/files** (**154 / 154 tests**: `98` backend + `56` frontend), TypeScript type checks, and production builds passed with **0 failures** and **0 skipped tests**.
