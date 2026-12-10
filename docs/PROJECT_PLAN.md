# Event Ticket Booking System — Architecture & Project Plan

> **Status:** Architecture & Design Phase (Awaiting Approval — No Application Code Generated)  
> **Related Documents:** [API_DESIGN.md](./API_DESIGN.md) | [DATABASE_DESIGN.md](./DATABASE_DESIGN.md)

---

## Table of Contents

- [Assessment Analysis & Ambiguities](#assessment-analysis--ambiguities)
- [1. Functional Requirements](#1-functional-requirements)
- [2. Non-Functional Requirements](#2-non-functional-requirements)
- [3. System Architecture](#3-system-architecture)
- [4. Backend Module Architecture](#4-backend-module-architecture)
- [5. Frontend Module Architecture](#5-frontend-module-architecture)
- [6. Database Entity Relationships (Summary)](#6-database-entity-relationships-summary)
- [7. API Surface Overview](#7-api-surface-overview)
- [8. Authentication and Authorization Flow](#8-authentication-and-authorization-flow)
- [9. Ticket Booking Workflow](#9-ticket-booking-workflow)
- [10. Cancellation Workflow](#10-cancellation-workflow)
- [11. Database Transaction Strategy (Summary)](#11-database-transaction-strategy-summary)
- [12. Error-Handling Strategy](#12-error-handling-strategy)
- [13. Security Considerations](#13-security-considerations)
- [14. Edge Cases](#14-edge-cases)
- [15. TDD Implementation Roadmap](#15-tdd-implementation-roadmap)
- [Key Technical Decisions & Trade-offs](#key-technical-decisions--trade-offs)

---

## Assessment Analysis & Ambiguities

### Current Workspace Baseline
Inspection of the repository confirms the backend scaffold is initialized with:
- **Express `5.3.0`** (supports native Promise rejection forwarding from `async` route handlers directly to error middleware), `cors`, `helmet`, `dotenv`.
- **TypeScript `7.0.2`**, `tsx`, `supertest ^7.3.2`, and **`vitest ^5.1.2`** (already configured as `npm test` in `backend/package.json` and used in `backend/tests/health.test.ts`).
- `frontend/` is currently empty and awaits scaffolding with React, TypeScript, Vite, Tailwind CSS, Vitest, and React Testing Library.

### Ambiguous Requirements & Proposed Interpretations

| # | Ambiguity | Options Considered | Proposed Interpretation |
|---|---|---|---|
| **A1** | **Seating Model** ("Admin can add seats to an existing event" / "Booking must not exceed available seats") | (a) Individual numbered seat map (`seats` table with row/col) vs. (b) General Admission integer capacity (`totalSeats`, `availableSeats`). | **General Admission capacity model**. The prompt specifies integer ticket quantities and adding seats to an event without seat numbers, sections, or seat maps. Tracking `totalSeats` and `availableSeats` on `Event` prevents overengineering while remaining atomic and fast. |
| **A2** | **Admin Account Creation** ("Public registration must never allow users to assign themselves ADMIN privileges") | (a) Hardcoded backdoor endpoint vs. (b) Database seed script / CLI from env vars (`ADMIN_EMAIL`, `ADMIN_PASSWORD`). | **Seed script only** (`prisma/seed.ts`). Public `POST /api/auth/register` strictly assigns `role = USER` and rejects/ignores any `role` field in the request body. |
| **A3** | **Deleting Events That Have Bookings** | (a) Hard cascade delete (erases user booking history), (b) Block deletion if bookings exist (`ON DELETE RESTRICT`). | **Block deletion with `409 Conflict` if bookings exist** (`ON DELETE RESTRICT` on `bookings.event_id`). This prevents silent ticket loss and preserves booking/audit history. |
| **A4** | **Event Timing ("Upcoming", "Past", "Before event starts")** | (a) Date-only (`YYYY-MM-DD`) vs. (b) UTC timestamp (`TIMESTAMPTZ` / ISO 8601 `DateTime`). | **Full UTC `DateTime` (`eventDate`)** representing event start time. "Upcoming" means `eventDate > NOW()`. Once `NOW() >= eventDate`, the event is considered started/past—neither new bookings nor cancellations are permitted. |
| **A5** | **Admin Visibility of Past Events** | (a) Hide past events everywhere vs. (b) Default `GET /api/events` to upcoming (`eventDate > NOW()`), allow Admin filter `includePast=true`. | **Default upcoming for public**, optional `includePast=true` query parameter honored only for authenticated `ADMIN` users (or dedicated admin view), and `GET /api/bookings` always returns a user's historical + upcoming bookings. |
| **A6** | **Adding Seats to an Event** | (a) Increment-only (`additionalSeats > 0`) vs. (b) Overwriting `totalSeats` via update. | **Both safely supported**: dedicated `PATCH /api/events/:id/seats` taking `{ additionalSeats: positiveInt }` (atomically increments `totalSeats` and `availableSeats` on upcoming events), and `PATCH /api/events/:id` rejects reducing `totalSeats` below `bookedSeats` (`totalSeats - availableSeats`). |
| **A7** | **Pricing & Currency** | (a) Float (`DOUBLE PRECISION`), (b) `DECIMAL(10, 2)`, (c) Integer cents. | **`DECIMAL(10, 2)` in PostgreSQL** (single currency, e.g., USD/INR formatted on UI), validated by Zod as finite non-negative with at most 2 decimal places (`>= 0`). Monetary arithmetic (`price * quantity`) is computed in integer minor units (cents) before persisting `totalPrice` to avoid floating-point rounding drift. |
| **A8** | **Payments & Refunds on Cancellation** | (a) Simulated payment gateway vs. (b) Out of scope. | **Out of scope** (not requested). Bookings record `totalPrice` as a price snapshot at purchase time; cancellation updates `status` to `CANCELLED` (recording the change in `updatedAt`) and restores `availableSeats` without payment gateway integration. |
| **A9** | **Test Runner Discrepancy (Jest vs. Vitest)** | Stack lists `Jest, Supertest, Vitest, React Testing Library`, while `backend/package.json` already uses `vitest`. | **Standardize on Vitest + Supertest (backend) and Vitest + React Testing Library (frontend)**. Vitest shares Jest's assertion/mocking API (`describe`, `it`, `expect`, `vi`) with native TypeScript/ESM support and zero Babel/ts-jest config overhead. |
| **A10** | **JWT Delivery & Storage** | (a) `Authorization: Bearer <token>` header + `localStorage` vs. (b) `HttpOnly` cookies. | **`Authorization: Bearer <token>` header** in API design (clean, stateless, easy to test via Supertest and SPA `fetch`), paired with strict XSS mitigations (React escaping, Helmet/CSP, short-to-medium token TTL). Documented trade-off in [Section 13](#13-security-considerations). |

---

## 1. Functional Requirements

### 1.1 Authentication & User Management
- **FR-AUTH-01:** Users can register with `name`, `email` (unique, case-insensitive normalized to lowercase), and `password`.
- **FR-AUTH-02:** Public registration always assigns the `USER` role; any client-supplied `role` field is rejected (strict Zod schema) or never trusted.
- **FR-AUTH-03:** Passwords must be hashed with `bcrypt` before persistence; plaintext passwords are never stored or returned in API responses or logs.
- **FR-AUTH-04:** Users and Admins can authenticate via `email` and `password` and receive a signed JWT containing `sub` (userId) and `role`.
- **FR-AUTH-05:** Authenticated users can fetch their own profile (`GET /api/auth/me`).
- **FR-AUTH-06:** System supports `USER` and `ADMIN` roles enforced by backend authorization middleware on every protected endpoint.

### 1.2 Event Management
- **FR-EVT-01:** Only `ADMIN` users can create events (`eventCode`, `name`, `description`, `venue`, `category` enum, `eventDate`, `ticketPrice`, `totalSeats`). On creation, `availableSeats` is initialized equal to `totalSeats`.
- **FR-EVT-02:** Only `ADMIN` users can update event details (`eventCode`, `name`, `description`, `venue`, `category`, `eventDate`, `ticketPrice`). Updating `totalSeats` directly (if permitted) must never drop `totalSeats` below already booked seats, and adjusts `availableSeats` consistently inside a transaction.
- **FR-EVT-03:** Only `ADMIN` users can add seats (`additionalSeats` positive whole number) to an existing upcoming event, atomically incrementing both `totalSeats` and `availableSeats`.
- **FR-EVT-04:** Only `ADMIN` users can delete an event. Deletion is blocked (`409 Conflict`) if the event has existing bookings (`ON DELETE RESTRICT`).
- **FR-EVT-05:** All users (authenticated or unauthenticated) can view upcoming events (`eventDate > NOW()`) and inspect single event details.
- **FR-EVT-06:** Users can search and filter upcoming events by:
  - Event name (`search` / `q` — case-insensitive partial match on `name`)
  - `venue` (case-insensitive partial match)
  - `category` (normalized uppercase `EventCategory` enum match)
  - Date range (`startDate` and/or `endDate`)
  - Price range (`minPrice` and/or `maxPrice`)
  - Pagination (`page`, `limit`) and sorting (`eventDate`, `ticketPrice`).

### 1.3 Ticket Booking
- **FR-BKG-01:** Only authenticated users (`USER` or `ADMIN`) can create bookings.
- **FR-BKG-02:** Ticket quantity (`tickets`) must be a positive whole number (`integer >= 1`).
- **FR-BKG-03:** Past or already-started events (`eventDate <= NOW()`) cannot be booked.
- **FR-BKG-04:** Requested `tickets` must not exceed `availableSeats` at the time of transaction commit.
- **FR-BKG-05:** Under concurrent booking requests for the last remaining seats, the system must strictly prevent overselling (`availableSeats >= 0` invariant).
- **FR-BKG-06:** Successful bookings are persisted in PostgreSQL with `status = CONFIRMED`, `tickets`, `totalPrice` (snapshot of `event.ticketPrice * tickets`), `userId`, `eventId`, and `bookedAt`.
- **FR-BKG-07:** Authenticated users can view their own bookings (`GET /api/bookings`, `GET /api/bookings/:id`).

### 1.4 Booking Cancellation
- **FR-CNC-01:** Only the booking owner (`booking.userId === req.user.id`) can cancel a booking (Admins cannot arbitrarily cancel another user's booking via this flow unless explicitly specified; ownership is strictly enforced).
- **FR-CNC-02:** Cancellation is permitted only before the event starts (`event.eventDate > NOW()`).
- **FR-CNC-03:** A booking cannot be cancelled twice (`status === 'CANCELLED'` returns `409 Conflict`).
- **FR-CNC-04:** Cancelling a booking atomically marks `status = 'CANCELLED'` (updating `updatedAt`) and restores `tickets` seats back to `event.availableSeats`.

---

## 2. Non-Functional Requirements

| Category | Requirement | Target / Implementation Approach |
|---|---|---|
| **Data Consistency** | Zero overselling & zero lost seat restorations | ACID PostgreSQL transactions with row-level locking / atomic conditional updates + DB `CHECK` constraints. |
| **Performance** | Fast catalog search and booking response | Indexed filter columns (`eventDate`, `category`, `venue`, `price`), paginated list endpoints (`default 10`, `max 50`), p95 API latency `< 200ms` under normal load. |
| **Security** | Protection against common web vulnerabilities (OWASP) | `bcrypt` (cost 10–12), HMAC-SHA256 JWT with verified secret, strict Zod input validation, Helmet security headers, CORS allowlist, rate limiting on auth routes, parameterized Prisma queries. |
| **Reliability** | Predictable failure behavior under contention or bad input | Centralized error middleware, graceful DB/Prisma error mapping, explicit HTTP status codes, health check endpoint (`/api/health`). |
| **Maintainability** | Clean separation of concerns & testability | Layered backend (`routes -> middlewares -> controllers -> services -> prisma`), modular React feature structure, strict TypeScript (`strict: true`). |
| **Testability** | High confidence via TDD | Automated unit tests (services, validators, UI components) + integration tests (Supertest against real test PostgreSQL DB, including concurrency tests). |

---

## 3. System Architecture

The application follows a **pragmatic 3-tier monolithic architecture** (React SPA + RESTful Express API + PostgreSQL), ideal for an assessment-scale production-grade system without microservice overhead.

```mermaid
flowchart LR
    subgraph Client ["Client Tier (Browser)"]
        SPA["React + TypeScript SPA<br/>(Vite + Tailwind CSS)"]
    end

    subgraph Server ["Application Tier (Node.js + Express 5)"]
        direction TB
        MW["Security & Cross-Cutting Middleware<br/>(Helmet, CORS, JSON Parser, Rate Limit)"]
        Router["REST API Router (/api/*)<br/>(Auth, Events, Bookings, Health)"]
        ValAuth["Zod Validation &<br/>JWT / RBAC Middleware"]
        Svc["Domain Services<br/>(Auth, Event, Booking)"]
        Err["Global Error Handler"]
        MW --> Router --> ValAuth --> Svc
        Router -.-> Err
        ValAuth -.-> Err
        Svc -.-> Err
    end

    subgraph Data ["Data Tier"]
        Prisma["Prisma Client ORM"]
        PG[("PostgreSQL Database<br/>(ACID Transactions & Row Locks)")]
        Prisma --> PG
    end

    SPA -- "HTTPS / JSON<br/>Authorization: Bearer JWT" --> MW
    Svc --> Prisma
```

### Architectural Rationale
- **Decoupled SPA + REST API:** Allows independent testing (Supertest on Express `app`, Vitest + RTL on React components) and clean API contract boundaries.
- **Monolith over Microservices:** Auth, Events, and Bookings share transactional boundaries (especially Event capacity and Booking state); keeping them in one Express service with PostgreSQL transactions avoids distributed 2PC/Saga complexity.

---

## 4. Backend Module Architecture

The backend uses a **feature-oriented layered architecture** where HTTP concerns, validation, business logic, and persistence are strictly separated.

### Directory Layout

```text
backend/
├── prisma/
│   ├── schema.prisma          # User, Event, Booking models & enums
│   ├── migrations/            # SQL migrations + CHECK constraints
│   └── seed.ts                # Idempotent admin & sample event seeding
├── src/
│   ├── app.ts                 # Express app assembly (middleware, routes, error handler)
│   ├── server.ts              # Process entry point, env validation, DB connect, graceful shutdown
│   ├── config/
│   │   ├── env.ts             # Zod-validated environment variables
│   │   └── prisma.ts          # Singleton PrismaClient instance
│   ├── errors/
│   │   └── AppError.ts        # Domain error classes (BadRequest, Unauthorized, Forbidden, NotFound, Conflict)
│   ├── middlewares/
│   │   ├── auth.middleware.ts     # JWT verification -> attaches req.user
│   │   ├── role.middleware.ts     # RBAC guard (requireRole('ADMIN'))
│   │   ├── validate.middleware.ts # Generic Zod body/query/params validator
│   │   ├── rateLimit.middleware.ts# Auth brute-force protection
│   │   └── error.middleware.ts    # Centralized error mapper (AppError, Zod, Prisma, JWT)
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── auth.routes.ts
│   │   │   ├── auth.controller.ts
│   │   │   ├── auth.service.ts
│   │   │   └── auth.schema.ts
│   │   ├── events/
│   │   │   ├── event.routes.ts
│   │   │   ├── event.controller.ts
│   │   │   ├── event.service.ts
│   │   │   └── event.schema.ts
│   │   └── bookings/
│   │       ├── booking.routes.ts
│   │       ├── booking.controller.ts
│   │       ├── booking.service.ts
│   │       └── booking.schema.ts
│   └── utils/
│       ├── jwt.ts             # signToken / verifyToken wrappers
│       └── password.ts        # hashPassword / comparePassword (bcrypt)
└── tests/
    ├── setup.ts               # Test DB truncation / lifecycle helpers
    ├── unit/                  # Service, schema, and utility unit tests
    └── integration/           # Supertest + real PostgreSQL API & concurrency tests
```

### Layer Responsibilities
1. **Routes (`*.routes.ts`):** Bind HTTP verbs/paths, apply `authenticate`, `requireRole`, and `validate(schema)` middleware, and delegate to controllers.
2. **Validation (`*.schema.ts` + `validate.middleware.ts`):** Parse and coerce `body`, `query`, and `params` with Zod before controllers execute. Strips unknown fields using `.strict()` where security-critical (e.g., registration).
3. **Controllers (`*.controller.ts`):** Thin HTTP adapters. Extract validated inputs and `req.user`, invoke service methods, and format HTTP status + JSON responses. Zero SQL/Prisma or business logic.
4. **Services (`*.service.ts`):** Own all domain rules, authorization invariants (e.g., booking ownership), monetary calculations, and `prisma.$transaction` blocks. Throw semantic `AppError` subclasses.
5. **Prisma Layer (`config/prisma.ts`):** Manages connection pooling and transactional queries.

---

## 5. Frontend Module Architecture

The frontend is a **React + TypeScript + Vite + Tailwind CSS** Single Page Application organized around features and shared UI primitives.

### Directory Layout

```text
frontend/
├── src/
│   ├── main.tsx
│   ├── App.tsx                    # Router & global providers (AuthProvider, Toast/Error boundary)
│   ├── api/
│   │   ├── client.ts              # Fetch/Axios wrapper: baseURL, Bearer token injection, 401 handling
│   │   ├── auth.api.ts
│   │   ├── events.api.ts
│   │   └── bookings.api.ts
│   ├── context/
│   │   └── AuthContext.tsx        # Current user state, login/register/logout actions, token hydration
│   ├── types/
│   │   └── index.ts               # Shared TypeScript interfaces matching API DTOs
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Navbar.tsx
│   │   │   └── ProtectedRoute.tsx # Guards authenticated & ADMIN-only routes
│   │   └── ui/                    # Reusable Tailwind primitives (Button, Input, Badge, Modal, Alert)
│   ├── features/
│   │   ├── auth/
│   │   │   ├── LoginPage.tsx
│   │   │   └── RegisterPage.tsx
│   │   ├── events/
│   │   │   ├── EventsListPage.tsx # Search/filter bar + pagination + event grid
│   │   │   ├── EventFilters.tsx   # Name, venue, category, date range, price range inputs
│   │   │   ├── EventCard.tsx
│   │   │   └── EventDetailPage.tsx# Full event view + ticket quantity selector & booking action
│   │   ├── bookings/
│   │   │   └── MyBookingsPage.tsx # Booking history + status badges + Cancel button (with confirmation)
│   │   └── admin/
│   │       ├── AdminDashboardPage.tsx # Event table + delete/edit/add-seats actions
│   │       ├── EventFormModal.tsx     # Create/Edit event form with client-side Zod validation
│   │       └── AddSeatsModal.tsx      # Increment available seats form
│   └── tests/                     # Vitest + React Testing Library component & flow tests
└── vite.config.ts                 # Dev proxy `/api -> http://localhost:5000` + Vitest config
```

### Frontend State & Data Flow Decisions
- **No Redux/Zustand:** React Context (`AuthContext`) + local component state/custom hooks (`useEvents`, `useBookings`) are sufficient for 3 core resources. Avoiding heavy global stores keeps the bundle lean and tests fast.
- **Client-side validation mirrors backend Zod rules:** Immediate UX feedback on forms (e.g., positive integer ticket quantity, valid date/price ranges), while treating backend validation as the source of truth.
- **Optimistic UI avoided for seat counts:** After booking or cancelling, re-fetch the event/booking record from the server so the displayed `availableSeats` always reflects committed database truth.

---

## 6. Database Entity Relationships (Summary)

> Full schema, Prisma blueprint, indexes, check constraints, and SQL rationale are documented in [DATABASE_DESIGN.md](./DATABASE_DESIGN.md).

Three core entities cover all requirements without overengineering:
- **`User` (`users`)**: `id`, `name`, `email` (unique), `passwordHash`, `role` (`USER` | `ADMIN`), `createdAt`, `updatedAt`.
- **`Event` (`events`)**: `id`, `eventCode` (unique), `name`, `venue`, `category` (`EventCategory` enum), `description`, `eventDate`, `ticketPrice`, `totalSeats`, `availableSeats`, `createdAt`, `updatedAt`.
- **`Booking` (`bookings`)**: `id`, `userId` (FK -> `User`), `eventId` (FK -> `Event`), `tickets`, `totalPrice`, `status` (`CONFIRMED` | `CANCELLED`), `bookedAt`, `updatedAt`.

Relationships:
- `User 1 ──< N Booking` (Booking owner)
- `Event 1 ──< N Booking` (Booked event)

---

## 7. API Surface Overview

> Full request/response schemas, query parameters, validation rules, and HTTP status codes are documented in [API_DESIGN.md](./API_DESIGN.md).

| Group | Method & Path | Access | Purpose |
|---|---|---|---|
| **Health** | `GET /api/health` | Public | Service health check |
| **Auth** | `POST /api/auth/register` | Public | Register standard `USER` account |
| **Auth** | `POST /api/auth/login` | Public | Authenticate and receive JWT |
| **Auth** | `GET /api/auth/me` | Authenticated | Fetch current user profile |
| **Events** | `GET /api/events` | Public (optional Auth for Admin `includePast`) | List & search upcoming events |
| **Events** | `GET /api/events/:id` | Public | Get single event details |
| **Events** | `POST /api/events` | `ADMIN` | Create a new event |
| **Events** | `PATCH /api/events/:id` | `ADMIN` | Update event details |
| **Events** | `PATCH /api/events/:id/seats` | `ADMIN` | Add seats to an existing event |
| **Events** | `DELETE /api/events/:id` | `ADMIN` | Delete event (blocked if confirmed bookings exist) |
| **Bookings** | `POST /api/bookings` | Authenticated | Book tickets atomically |
| **Bookings** | `GET /api/bookings` | Authenticated | List current user's bookings |
| **Bookings** | `GET /api/bookings/:id` | Owner (or `ADMIN`) | Get single booking details |
| **Bookings** | `PATCH /api/bookings/:id/cancel` | Booking Owner | Cancel booking and restore seats |

---

## 8. Authentication and Authorization Flow

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (React SPA)
    participant R as Auth/Event Router
    participant AuthMW as authenticate Middleware
    participant RoleMW as requireRole Middleware
    participant Svc as Service Layer
    participant DB as PostgreSQL

    Note over C,DB: Registration & Login
    C->>R: POST /api/auth/register { name, email, password }
    R->>Svc: Validate (reject/strip role), hash password (bcrypt)
    Svc->>DB: INSERT User (role = 'USER')
    DB-->>Svc: Created User
    Svc-->>C: 201 Created { user, token (JWT) }

    C->>R: POST /api/auth/login { email, password }
    R->>Svc: Find user by normalized email
    Svc->>DB: SELECT User
    DB-->>Svc: User record
    Svc->>Svc: bcrypt.compare(password, passwordHash)
    Svc-->>C: 200 OK { user, token (JWT: sub, role, exp) }

    Note over C,DB: Protected Admin Request
    C->>R: POST /api/events (Header: Authorization: Bearer <JWT>)
    R->>AuthMW: Verify JWT signature & expiration
    alt Invalid / Missing / Expired JWT
        AuthMW-->>C: 401 Unauthorized
    else Valid JWT
        AuthMW->>RoleMW: Attach req.user = { id, role }
        RoleMW->>RoleMW: Check req.user.role === 'ADMIN'
        alt Role is USER
            RoleMW-->>C: 403 Forbidden
        else Role is ADMIN
            RoleMW->>Svc: Execute createEvent(data, req.user.id)
            Svc->>DB: INSERT Event
            DB-->>C: 201 Created
        end
    end
```

### Key Rules
- **Stateless JWT:** Signed with HS256 using `JWT_SECRET` (minimum 32 chars enforced at startup), carrying `{ sub: user.id, role: user.role }`, expiring per `JWT_EXPIRES_IN` (default `24h`).
- **Role Verification:** `authenticate` verifies the token; `requireRole('ADMIN')` checks `req.user.role`. Even if a user modifies client UI state, server middleware enforces RBAC on every admin route.
- **Privilege Escalation Prevention:** Registration schema uses Zod `.strict()` and does not accept `role`. Prisma `create` hardcodes `role: Role.USER`.

---

## 9. Ticket Booking Workflow

```mermaid
sequenceDiagram
    autonumber
    participant U as Authenticated User
    participant API as Booking Controller
    participant Val as Zod Validator
    participant Svc as Booking Service
    participant DB as PostgreSQL (TX)

    U->>API: POST /api/bookings { eventId, tickets }
    API->>Val: Validate UUID & tickets (int >= 1)
    alt Invalid payload
        Val-->>U: 400 Bad Request
    end
    API->>Svc: createBooking(userId, eventId, tickets)
    Svc->>DB: BEGIN TRANSACTION

    Svc->>DB: SELECT id, ticket_price, event_date, available_seats FROM events WHERE id = $1 FOR UPDATE
    alt Event not found
        DB-->>Svc: No row
        Svc->>DB: ROLLBACK
        Svc-->>U: 404 Not Found
    else Event already started (event_date <= NOW())
        Svc->>DB: ROLLBACK
        Svc-->>U: 400 / 409 Event has already started or passed
    else Insufficient seats (available_seats < tickets)
        Svc->>DB: ROLLBACK
        Svc-->>U: 409 Conflict (Insufficient seats available)
    else Valid & seats available
        Svc->>DB: UPDATE events SET available_seats = available_seats - tickets WHERE id = $1
        Svc->>DB: INSERT INTO bookings (user_id, event_id, tickets, total_price, status='CONFIRMED')
        Svc->>DB: COMMIT TRANSACTION
        DB-->>Svc: Persisted Booking + Event summary
        Svc-->>U: 201 Created { booking }
    end
```

### Why `SELECT ... FOR UPDATE` inside `prisma.$transaction`?
Under simultaneous requests for the last remaining seats, transaction T2 blocks briefly at `SELECT ... FOR UPDATE` until T1 commits or rolls back. Once T1 commits the decremented `available_seats`, T2 reads the **fresh post-commit seat count** and immediately receives `409 Conflict` if insufficient seats remain—guaranteeing zero overselling without `SERIALIZABLE` retry loops. (See [DATABASE_DESIGN.md](./DATABASE_DESIGN.md#4-database-transaction-strategy) for full details.)

---

## 10. Cancellation Workflow

```mermaid
flowchart TD
    A["PATCH /api/bookings/:id/cancel<br/>(Authenticated User)"] --> B["Validate bookingId format (UUID)"]
    B --> C["BEGIN PostgreSQL Transaction"]
    C --> D["SELECT booking + joined event<br/>WHERE booking.id = :id FOR UPDATE"]
    D --> E{"Booking exists?"}
    E -- No --> E1["ROLLBACK -> 404 Not Found"]
    E -- Yes --> F{"booking.userId === req.user.id?"}
    F -- No --> F1["ROLLBACK -> 403 Forbidden"]
    F -- Yes --> G{"booking.status === 'CANCELLED'?"}
    G -- Yes --> G1["ROLLBACK -> 409 Conflict<br/>(Already cancelled)"]
    G -- No --> H{"event.eventDate > NOW()?"}
    H -- No --> H1["ROLLBACK -> 400/409<br/>(Event already started/passed)"]
    H -- Yes --> I["Lock/Update event:<br/>availableSeats = availableSeats + booking.tickets"]
    I --> J["Update booking:<br/>status = 'CANCELLED' (updates updatedAt)"]
    J --> K["COMMIT Transaction"]
    K --> L["Return 200 OK { updatedBooking }"]
```

---

## 11. Database Transaction Strategy (Summary)

> Detailed locking semantics, isolation levels, and SQL guarantees are in [DATABASE_DESIGN.md](./DATABASE_DESIGN.md).

- **Isolation Level:** PostgreSQL default `READ COMMITTED` paired with explicit row-level pessimistic locking (`SELECT ... FOR UPDATE`) on the target `Event` (for booking and adding seats) and `Booking` + `Event` (for cancellation).
- **Lock Ordering:** Whenever both `Booking` and `Event` rows are updated in a transaction (cancellation), lock `Booking` then `Event` (or lock `Event` consistently across booking/cancellation/seat-addition). Locking `Event` first or `Booking` -> `Event` with single-event scope avoids multi-resource cycles; specifically, acquiring `FOR UPDATE` on `Event` in booking, seat-addition, and cancellation (locking `Booking` then `Event`, or locking `Event` first via joined query) keeps lock acquisition predictable and deadlock-free.
- **DB-Level Safety Net:** PostgreSQL `CHECK` constraints (`available_seats >= 0`, `available_seats <= total_seats`, `tickets > 0`, `ticket_price >= 0`) ensure no application bug can ever violate seat capacity or pricing invariants.

---

## 12. Error-Handling Strategy

### Centralized Error Hierarchy
Custom `AppError` base class (`statusCode`, `code`, `message`, `details?`, `isOperational = true`) with concrete subclasses:
- `ValidationError` (`400`, `VALIDATION_ERROR`)
- `UnauthorizedError` (`401`, `UNAUTHORIZED`)
- `ForbiddenError` (`403`, `FORBIDDEN`)
- `NotFoundError` (`404`, `NOT_FOUND`)
- `ConflictError` (`409`, `CONFLICT`)

### Global Express 5 Error Middleware
Express 5 automatically forwards rejected promises from `async` route handlers/middlewares to `(err, req, res, next)`. The global error handler maps:
1. **`AppError` instances** -> exact `statusCode`, machine-readable `code`, message, and optional field details.
2. **`ZodError`** -> `400 Bad Request` with structured field-level `{ field, message }` array.
3. **Prisma Known Request Errors (`PrismaClientKnownRequestError`)**:
   - `P2002` (unique constraint, e.g., duplicate email) -> `409 Conflict`
   - `P2025` (record not found) -> `404 Not Found`
   - `P2003` (foreign key constraint) -> `400 Bad Request` or `409 Conflict`
4. **JWT Errors (`JsonWebTokenError`, `TokenExpiredError`)** -> `401 Unauthorized`
5. **Unhandled / Unknown Errors** -> `500 Internal Server Error` with generic public message (`"Internal server error"`) and full stack trace logged server-side only (never leaked to clients in production).

### Frontend Error Handling
- `api/client.ts` parses the standardized JSON error envelope `{ success: false, error: { code, message, details } }` into a typed `ApiError`.
- `401 Unauthorized` clears expired auth state in `AuthContext` and redirects to `/login` (except on login/register forms where inline error messages are displayed).
- Inline field errors are rendered directly below invalid form inputs; transient/operational failures (e.g., `409 Conflict` when seats sold out mid-checkout) display actionable alert banners and refresh event availability.

---

## 13. Security Considerations

| Threat / Area | Mitigation |
|---|---|
| **Password Storage** | `bcrypt` hashing with salt rounds `10` (configurable `10–12`), timing-safe comparison via `bcrypt.compare`. |
| **Privilege Escalation** | Registration endpoint strictly validates input with Zod `.strict()` (rejects unknown fields including `role`) and hardcodes `role: 'USER'`. Admin users are created solely via DB seed. |
| **Token Forgery / Theft** | Strong `JWT_SECRET` required at startup (app fails fast if missing/weak). Short/moderate token expiration (`24h`). Note on storage: `Authorization: Bearer` with `localStorage` is simple for SPA + API testing; mitigate XSS via React's default escaping, zero `dangerouslySetInnerHTML`, and `helmet` CSP headers. (Can upgrade to `HttpOnly` cookie if browser-only deployment is prioritized.) |
| **IDOR (Insecure Direct Object Reference)** | Booking read (`GET /api/bookings/:id`) and cancel (`PATCH /api/bookings/:id/cancel`) strictly verify `booking.userId === req.user.id` inside service/transaction logic. |
| **SQL Injection** | Prisma parameterized queries everywhere; any raw SQL (`SELECT ... FOR UPDATE`) uses `Prisma.sql` tagged template parameterization (`$queryRaw\`...\``), never string interpolation. |
| **Brute-Force Attacks** | Express rate limiting on `/api/auth/login` and `/api/auth/register` (disabled or loosened in `NODE_ENV=test` so automated test suites are unaffected). |
| **HTTP Hardening** | `helmet()` middleware (already present), explicit `cors({ origin: ALLOWED_ORIGINS })` configuration in production, JSON body size limit (`express.json({ limit: '10kb' })`). |
| **Sensitive Data Leakage** | Prisma `select` / response DTO mappers ensure `passwordHash` is never serialized into API responses or logs. |

---

## 14. Edge Cases

### Authentication
1. **Duplicate email with different casing** (`User@Example.com` vs `user@example.com`): Normalize email with `.trim().toLowerCase()` before validation, lookup, and persistence.
2. **Self-assigning `ADMIN` during registration**: Sending `{ "role": "ADMIN" }` in `POST /api/auth/register` returns `400 Bad Request` (strict Zod schema).
3. **Deleted/non-existent user holding a valid JWT**: Auth middleware or user-scoped service verifies user still exists (or FK/profile lookup handles missing user with `401`/`404`).

### Event Management
4. **Creating an event in the past**: Rejected with `400 Bad Request` (`eventDate` must be in the future).
5. **Updating `eventDate` to the past** or **`totalSeats` below already booked seats**: Rejected (`400` for past date; `409 Conflict` if `newTotalSeats < (totalSeats - availableSeats)`).
6. **Adding `0` or negative or fractional seats**: Rejected (`400 Bad Request`, must be integer `>= 1`).
7. **Adding seats to a past event**: Rejected (`400`/`409` — cannot add seats to an event that has already started/ended).
8. **Deleting an event with existing bookings**: Rejected with `409 Conflict` (`ON DELETE RESTRICT` foreign key constraint) to protect existing ticket records and audit history.
9. **Search filter edge cases**: `minPrice > maxPrice` or `startDate > endDate` returns `400 Bad Request`; empty search results return `200 OK` with `data: []` and `total: 0`; `limit` capped at `50` to prevent memory/DB abuse.
10. **Free events (`ticketPrice = 0`)**: Allowed (`ticketPrice >= 0`), so free community events work cleanly alongside paid events.

### Ticket Booking
11. **Zero, negative, float, or non-numeric `tickets`** (`0`, `-2`, `1.5`, `"2"`): Rejected (`400 Bad Request`) by strict Zod integer validation.
12. **Booking for a non-existent event**: Returns `404 Not Found`.
13. **Booking at the exact start boundary (`NOW() >= eventDate`)**: Rejected (`400`/`409`).
14. **Two users simultaneously booking the last 2 seats** (each requesting 2 when 2 remain): Transaction row lock guarantees exactly one succeeds (`201 Created`) and one fails (`409 Conflict`), leaving `availableSeats = 0`.
15. **User booking multiple times for the same event**: Allowed (requirements do not forbid multiple separate bookings by the same user, as long as total `availableSeats` is respected).

### Booking Cancellation
16. **Cancelling another user's booking**: Returns `403 Forbidden`.
17. **Cancelling the same booking twice** (sequentially or concurrently via double-click): Row lock + `status === 'CANCELLED'` check guarantees seat restoration executes **at most once**; second request receives `409 Conflict`.
18. **Cancelling after event has started (`NOW() >= eventDate`)**: Rejected (`409 Conflict` / `400`).
19. **Concurrent booking + cancellation on the same event**: Both lock the event row cleanly; `availableSeats` remains strictly consistent (`0 <= availableSeats <= totalSeats`).

---

## 15. TDD Implementation Roadmap

Every feature will follow strict **Red -> Green -> Refactor** cycles. Integration tests run against a dedicated PostgreSQL test database (`DATABASE_URL_TEST`).

### Phase 1: Foundation, Config & Database Schema
- **Tasks:** Setup Prisma + PostgreSQL, schema & migrations (with SQL `CHECK` constraints), `env.ts` Zod config, `AppError` hierarchy, global error middleware, `seed.ts`.
- **Tests First (Red -> Green):**
  - Extend `health.test.ts` and add unit tests for `AppError`, `error.middleware.ts` (Zod, Prisma `P2002`/`P2025`, JWT error mapping).
  - Verify DB `CHECK` constraints reject negative `availableSeats` at database level.

### Phase 2: Authentication & RBAC
- **Tasks:** `password.ts`, `jwt.ts`, `auth.schema.ts`, `auth.service.ts`, `auth.controller.ts`, `auth.middleware.ts`, `role.middleware.ts`, `auth.routes.ts`.
- **Tests First:**
  - Unit tests: password hashing/verification, JWT signing/expiry/tamper rejection, registration schema rejects `role: "ADMIN"`.
  - Integration tests (Supertest): `POST /api/auth/register` (201, duplicate email 409, role escalation blocked 400), `POST /api/auth/login` (200, wrong password 401), `GET /api/auth/me` (200, missing/invalid token 401).

### Phase 3: Event Management & Search
- **Tasks:** `event.schema.ts`, `event.service.ts`, `event.controller.ts`, `event.routes.ts`.
- **Tests First:**
  - Unit tests: query filter validation (`minPrice > maxPrice`, `startDate > endDate`, pagination bounds).
  - Integration tests (Supertest):
    - Admin CRUD: `POST /api/events` (201 for ADMIN, 403 for USER, 401 unauthenticated), `PATCH /api/events/:id` (seat bounds validation), `PATCH /api/events/:id/seats` (atomic seat increment), `DELETE /api/events/:id` (409 when confirmed bookings exist, 200/204 when none).
    - Public search: `GET /api/events` excludes past events by default, verifies every filter (`q`, `venue`, `category`, date range, price range, pagination).

### Phase 4: Ticket Booking & Concurrency Control
- **Tasks:** `booking.schema.ts`, `booking.service.ts` (transactional `SELECT ... FOR UPDATE`), `booking.controller.ts`, `booking.routes.ts`.
- **Tests First:**
  - Unit tests: `tickets` validation (`0`, `-1`, `1.5`), price calculation in cents.
  - Integration tests (Supertest):
    - Successful booking (201, decrements `availableSeats`, snapshots `totalPrice`).
    - Rejections: past event, exceeding `availableSeats` (409), unauthenticated (401), invalid `tickets` (400).
    - **Concurrency Test:** Fire 10 simultaneous `Promise.all` booking requests of `tickets = 1` against an event with `availableSeats = 3` -> verify **exactly 3 succeed (201)**, **7 fail (409)**, and final `availableSeats === 0`.

### Phase 5: Booking Cancellation
- **Tasks:** `cancelBooking` transactional workflow + `GET /api/bookings`, `GET /api/bookings/:id`, `PATCH /api/bookings/:id/cancel`.
- **Tests First:**
  - Integration tests (Supertest):
    - Owner cancels upcoming confirmed booking -> `200`, `status = CANCELLED`, `availableSeats` restored.
    - Rejections: non-owner (`403`), already cancelled (`409`), event already started/past (`409`/`400`), non-existent booking (`404`).
    - **Double-Cancel Concurrency Test:** Fire 2 simultaneous cancel requests on the same booking -> **exactly 1 succeeds**, **1 fails (409)**, seats restored **only once**.

### Phase 6: Frontend (React + TypeScript + Vite + Tailwind)
- **Tasks:** Initialize Vite React TS + Tailwind + Vitest + React Testing Library, API client, `AuthContext`, Events browsing/search, Event details & booking flow, My Bookings & cancellation, Admin dashboard (create/edit/delete/add seats).
- **Tests First (Vitest + RTL):**
  - Auth forms (validation, error display, login redirect).
  - Events list & filter interactions (search/filter query updates).
  - Booking form (prevents `<= 0` or `> availableSeats`, handles 409 error).
  - My Bookings (cancel button hidden/disabled for past or already-cancelled bookings; calls cancel API on confirmation).
  - ProtectedRoute (blocks non-admin from `/admin`).

---

## Key Technical Decisions & Trade-offs

1. **General Admission Capacity vs. Numbered Seat Entities:** Tracking `totalSeats` and `availableSeats` on `Event` avoids pre-generating thousands of `Seat` rows per event while satisfying every booking and seat-addition requirement. *Trade-off:* Cannot pick seat "A12" without a future `Seat` table extension.
2. **Pessimistic Row Locking (`SELECT ... FOR UPDATE`) vs. `SERIALIZABLE` Isolation:** Row-level locking on `Event` serializes concurrent mutations *only for that specific event* with predictable blocking and zero retry boilerplate, unlike `SERIALIZABLE` which forces application-level retry loops on serialization failures (`40001`).
3. **Vitest Everywhere vs. Jest + Vitest Split:** `backend/package.json` already ships with `vitest`. Keeping Vitest across both backend and frontend unifies tooling, avoids Jest TS/ESM configuration friction, and stays 100% compatible with Supertest and React Testing Library.
4. **Express 5 Native Async Forwarding:** Since Express `5.3.0` is installed, async handlers automatically forward rejections to the error middleware—eliminating repetitive `try/catch` or `asyncHandler` wrappers.
5. **No Overengineering:** No Redis cache, message queues, refresh token rotation tables, or payment mocks—everything runs cleanly on Express + PostgreSQL + Prisma + React.
