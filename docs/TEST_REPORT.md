# Test Report — Event Ticket Booking System

- **Date of Execution:** 2026-12-11
- **Branch:** `feature/ui-ux-polish`
- **Databases / Runtimes:** PostgreSQL (`event_booking_test` for real database & concurrency integration tests), Node.js (`--runInBand`), Vitest + `jsdom`

---

## 1. Executive Summary

| Package | Command | Framework | Suites / Files | Passed | Failed | Skipped | Pending | Duration |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Backend** | `npm run test:coverage -- --verbose` | Jest 30 + Supertest 7 | 13 / 13 | **90** | 0 | 0 | 0 | 5.595 s |
| **Frontend** | `npm run test:coverage` | Vitest 3 + React Testing Library 16 (`jsdom`) | 7 / 7 | **51** | 0 | 0 | 0 | 5.00 s |
| **Combined** | — | — | **20 / 20** | **141** | **0** | **0** | **0** | — |

Static TypeScript & production build verification also passed cleanly on both packages (`0` errors):
- Backend: `cd backend && npm run typecheck && npm run build:prod`
- Frontend: `cd frontend && npm run typecheck && npm run build` (`vite build` in `729ms`)

---

## 2. Backend Test Suite & Coverage

- **Command:** `cd backend && npm run test:coverage -- --verbose`
- **Framework:** Jest (`@swc/jest`), Supertest, Prisma Client against PostgreSQL (`event_booking_test`, truncated cleanly between tests via `resetDatabase()`).

### Suites & Test Counts (`90 / 90` Passed)

| Category | Test Suite | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| Integration | [tests/integration/event.test.ts](../backend/tests/integration/event.test.ts) | 19 | 0 | 0 |
| Integration | [tests/integration/auth.test.ts](../backend/tests/integration/auth.test.ts) | 14 | 0 | 0 |
| Integration | [tests/integration/booking.test.ts](../backend/tests/integration/booking.test.ts) | 13 | 0 | 0 |
| Integration | [tests/integration/bookingCancellation.test.ts](../backend/tests/integration/bookingCancellation.test.ts) | 10 | 0 | 0 |
| Integration | [tests/integration/security.audit.test.ts](../backend/tests/integration/security.audit.test.ts) | 6 | 0 | 0 |
| Integration | [tests/integration/database.constraints.test.ts](../backend/tests/integration/database.constraints.test.ts) | 4 | 0 | 0 |
| Integration | [tests/integration/health.test.ts](../backend/tests/integration/health.test.ts) | 3 | 0 | 0 |
| Unit | [tests/unit/auth.middleware.test.ts](../backend/tests/unit/auth.middleware.test.ts) | 6 | 0 | 0 |
| Unit | [tests/unit/event.validator.test.ts](../backend/tests/unit/event.validator.test.ts) | 5 | 0 | 0 |
| Unit | [tests/unit/errorHandler.test.ts](../backend/tests/unit/errorHandler.test.ts) | 4 | 0 | 0 |
| Unit | [tests/unit/security.unit.test.ts](../backend/tests/unit/security.unit.test.ts) | 3 | 0 | 0 |
| Unit | [tests/unit/booking.validator.test.ts](../backend/tests/unit/booking.validator.test.ts) | 2 | 0 | 0 |
| Unit | [tests/unit/appError.test.ts](../backend/tests/unit/appError.test.ts) | 1 | 0 | 0 |
| **Total** | **13 suites** | **90** | **0** | **0** |

### Backend Code Coverage (`All files`)

*(Configured in [backend/jest.config.cjs](../backend/jest.config.cjs); excludes `src/server.ts` bootstrap and `src/types/**/*.ts`.)*

| Statements | Branches | Functions | Lines |
| --- | --- | --- | --- |
| **92.55%** | **74.09%** | **97.75%** | **92.32%** |

---

## 3. Frontend Test Suite & Coverage

- **Command:** `cd frontend && npm run test:coverage`
- **Framework:** Vitest 3 (`@vitest/coverage-v8`), React Testing Library 16, `@testing-library/user-event`, `jsdom`.

### Files & Test Counts (`51 / 51` Passed)

| Test File | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| [src/tests/AuthPages.test.tsx](../frontend/src/tests/AuthPages.test.tsx) | 11 | 0 | 0 |
| [src/tests/EventsDashboard.test.tsx](../frontend/src/tests/EventsDashboard.test.tsx) | 9 | 0 | 0 |
| [src/tests/AdminDashboardPage.test.tsx](../frontend/src/tests/AdminDashboardPage.test.tsx) | 8 | 0 | 0 |
| [src/tests/App.test.tsx](../frontend/src/tests/App.test.tsx) | 6 | 0 | 0 |
| [src/tests/BookingPanel.test.tsx](../frontend/src/tests/BookingPanel.test.tsx) | 6 | 0 | 0 |
| [src/tests/MyBookingsPage.test.tsx](../frontend/src/tests/MyBookingsPage.test.tsx) | 6 | 0 | 0 |
| [src/tests/EventCard.test.tsx](../frontend/src/tests/EventCard.test.tsx) | 5 | 0 | 0 |
| **Total (7 files)** | **51** | **0** | **0** |

### Frontend Code Coverage (`All files`)

*(Configured in [frontend/vite.config.ts](../frontend/vite.config.ts); excludes `src/main.tsx` and `src/tests/**`.)*

| Statements | Branches | Functions | Lines |
| --- | --- | --- | --- |
| **93.93%** | **88.32%** | **86.75%** | **93.93%** |

---

## 4. Key Scenarios Verified

- **Authentication & Security:** User registration (`USER` forced, `.strict()` rejects `role: "ADMIN"`), duplicate email rejection, `bcrypt` hashing + `72`-byte limit, `HS256` JWT signing/pinning (`alg: "none"` and `HS384` rejected), per-IP `429` rate limiting on `/auth/register` & `/auth/login`, explicit CORS allowlist, open-redirect path sanitization, and production placeholder secret rejection.
- **Event Management & Seat Addition:** `ADMIN`-only create/update/delete/add-seats (`403` for `USER`, `401` unauthenticated), duplicate `eventCode` `409`, multi-filter search (`name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`) with pagination & sorting, delete blocked when bookings exist (`409`), and `POST /api/events/:id/add-seats` accepting both PDF `{ "seats": 50 }` and `{ "additionalSeats": 50 }` while rejecting missing/invalid/conflicting counts and past events.
- **Ticket Booking & Cancellation:** Positive integer quantity enforcement, rejection of past/started events, `DECIMAL(10, 2)` total price calculation & post-update price snapshot preservation, rollback on mid-transaction failure, real PostgreSQL concurrency test (10 concurrent users requesting 2 tickets each on a 5-seat event -> 2 succeed, 8 fail, 1 seat left), owner-only cancellation prior to event start, atomic seat restoration, and concurrent cancellation serialization.
- **Frontend & Restrictions:** Registration/login validation, `ProtectedRoute` & `RoleBasedRoute` guards, debounced search & range checks, `EventCard` disabled states (`isSoldOut || hasStarted`, including exact timestamp boundary), `BookingPanel` live calculation & conflict refresh, `MyBookingsPage` separation + confirmation modal, and `AdminDashboardPage` CRUD & add-seats modals.

---

## 5. Known Limitations & Unmeasured Scope

1. Frontend tests run inside `jsdom` with mocked Axios (`apiClient` / `authService` spies); no browser-level Playwright/Cypress E2E suite is configured.
2. `backend/src/server.ts` entrypoint startup/shutdown wiring and `frontend/src/main.tsx` are excluded from Jest/Vitest coverage collection.
3. CSS visual layout and physical breakpoint rendering are verified via Tailwind responsive classes and `jsdom` rather than headless pixel-diff assertions.

---

## 6. Overall Result

**PASS** — All **20 suites/files** (**141 / 141 tests**: `90` backend + `51` frontend), TypeScript type checks, and production builds passed with **0 failures** and **0 skipped tests**.
