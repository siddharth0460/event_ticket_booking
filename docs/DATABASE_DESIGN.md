# Event Ticket Booking System — PostgreSQL & Prisma Database Design

> **Status:** Database Design & Schema Complete (No API Endpoints Implemented Yet)  
> **Prisma Schema:** [schema.prisma](../backend/prisma/schema.prisma)  
> **Related Documents:** [PROJECT_PLAN.md](./PROJECT_PLAN.md) | [API_DESIGN.md](./API_DESIGN.md)

---

## 1. Mermaid Entity Relationship Diagram

```mermaid
erDiagram
    USERS {
        uuid id PK "DEFAULT gen_random_uuid()"
        varchar name "NOT NULL (100)"
        varchar email UK "NOT NULL, UNIQUE (255)"
        varchar password_hash "NOT NULL (255)"
        enum role "Role: USER | ADMIN"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
        timestamptz updated_at "NOT NULL"
    }

    EVENTS {
        uuid id PK "DEFAULT gen_random_uuid()"
        varchar event_code UK "NOT NULL, UNIQUE (50)"
        varchar name "NOT NULL (150)"
        varchar venue "NOT NULL (200)"
        enum category "EventCategory"
        text description "NOT NULL"
        timestamptz event_date "NOT NULL"
        decimal ticket_price "DECIMAL(10,2) >= 0"
        int total_seats "INT >= 1"
        int available_seats "0 <= available_seats <= total_seats"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
        timestamptz updated_at "NOT NULL"
    }

    BOOKINGS {
        uuid id PK "DEFAULT gen_random_uuid()"
        uuid user_id FK "NOT NULL -> users(id)"
        uuid event_id FK "NOT NULL -> events(id)"
        int tickets "INT >= 1"
        decimal total_price "DECIMAL(10,2) >= 0 (purchase snapshot)"
        enum status "BookingStatus: CONFIRMED | CANCELLED"
        varchar idempotency_key "NULLABLE (128), UNIQUE with user_id"
        timestamptz booked_at "NOT NULL DEFAULT NOW()"
        timestamptz updated_at "NOT NULL"
    }

    USERS ||--o{ BOOKINGS : "places (1:N)"
    EVENTS ||--o{ BOOKINGS : "receives (1:N)"
```

---

## 2. Relationships Explained

1. **User to Booking (`1 : N`, Mandatory Parent):**
   - One `User` can create **zero or many** `Booking` records over time (`bookings Booking[]`).
   - Every `Booking` belongs to **exactly one** `User` via a non-nullable `userId` foreign key (`user User @relation(...)`).
   - Anonymous bookings are impossible at the schema level because `user_id` is `NOT NULL`.

2. **Event to Booking (`1 : N`, Mandatory Parent):**
   - One `Event` can receive **zero or many** `Booking` records (`bookings Booking[]`).
   - Every `Booking` belongs to **exactly one** `Event` via a non-nullable `eventId` foreign key (`event Event @relation(...)`).

3. **User to Event (No Direct Foreign Key Needed):**
   - `Booking` acts as the associative domain entity linking `User` and `Event`. A user may book the same event multiple times as separate booking records, so `(user_id, event_id)` is intentionally **not** unique.

---

## 3. Primary Keys & Foreign Keys

### Primary Keys
- All three tables (`users`, `events`, `bookings`) use **`UUID` (`@db.Uuid` with `@default(uuid())`)** primary keys.
- **Why UUID over auto-increment integers?**
  - Prevents sequential ID enumeration attacks (e.g., guessing `/api/bookings/1`, `/api/bookings/2` or inferring business volume).
  - Keeps public identifiers safe across REST endpoints without needing a second external ID column.

### Foreign Keys & Referential Actions
| Foreign Key | References | `ON DELETE` | `ON UPDATE` | Rationale |
|---|---|---|---|---|
| `bookings.user_id` | `users.id` | `RESTRICT` | `CASCADE` | Prevents deleting a user account that owns historical/active bookings. |
| `bookings.event_id` | `events.id` | `RESTRICT` | `CASCADE` | Prevents deleting an event that has associated bookings, preserving ticket records and financial audit integrity. |

---

## 4. Database Constraints & Enums

### 4.1 PostgreSQL Enums
Using native PostgreSQL enums guarantees domain values at both the Prisma TypeScript layer and the database storage layer:
- **`Role`**: `USER`, `ADMIN` (default `USER`).
- **`EventCategory`**: `CONCERT`, `CONFERENCE`, `WORKSHOP`, `SPORTS`, `THEATER`, `COMEDY`, `FESTIVAL`, `NETWORKING`, `OTHER`.
- **`BookingStatus`**: `CONFIRMED`, `CANCELLED` (default `CONFIRMED`).

### 4.2 Unique & Nullability Constraints
- `users.email`: `NOT NULL` + `UNIQUE` (`@unique`). Application layer also normalizes emails via `.trim().toLowerCase()`.
- `events.event_code`: `NOT NULL` + `UNIQUE` (`@unique`)—e.g., `"EVT-2026-001"`—normalized to uppercase/trimmed at the service layer.
- `bookings(user_id, idempotency_key)`: Composite `UNIQUE` index (`bookings_user_id_idempotency_key_key`, added in `20261211193723_add_booking_idempotency_key`). `idempotency_key` is nullable (`NULL`s are distinct in PostgreSQL), preventing duplicate retries per user when `Idempotency-Key` is provided.
- All required business columns (`name`, `password_hash`, `venue`, `event_date`, `ticket_price`, `total_seats`, `available_seats`, `user_id`, `event_id`, `tickets`, `total_price`, `status`, `booked_at`) are `NOT NULL`.

### 4.3 Monetary Precision (`DECIMAL(10, 2)`)
- `events.ticket_price` and `bookings.total_price` use PostgreSQL **`DECIMAL(10, 2)`** (`NUMERIC(10, 2)`).
- Supports exact fixed-point arithmetic up to `99,999,999.99`, avoiding IEEE 754 binary floating-point rounding bugs (`0.1 + 0.2 !== 0.3`).
- `bookings.total_price` captures `event.ticket_price * tickets` at the exact moment of booking, so later Admin price updates never retroactively mutate historical bookings.

### 4.4 Domain `CHECK` Constraints (Enforced in PostgreSQL Migration SQL)
Because Prisma's `schema.prisma` syntax does not natively declare `CHECK` constraints, they are added directly in the initial migration SQL so PostgreSQL enforces invariants regardless of client or raw SQL access:

```sql
ALTER TABLE events
  ADD CONSTRAINT chk_events_ticket_price_non_negative
    CHECK (ticket_price >= 0),
  ADD CONSTRAINT chk_events_total_seats_positive
    CHECK (total_seats > 0),
  ADD CONSTRAINT chk_events_available_seats_non_negative
    CHECK (available_seats >= 0),
  ADD CONSTRAINT chk_events_available_lte_total
    CHECK (available_seats <= total_seats);

ALTER TABLE bookings
  ADD CONSTRAINT chk_bookings_tickets_positive
    CHECK (tickets > 0),
  ADD CONSTRAINT chk_bookings_total_price_non_negative
    CHECK (total_price >= 0);
```

---

## 5. Indexing Strategy

| Table | Index | Columns | Query / Requirement Served |
|---|---|---|---|
| `users` | Unique Index (implicit) | `(email)` | Fast login lookup (`WHERE email = $1`) & duplicate registration enforcement. |
| `events` | Unique Index (implicit) | `(event_code)` | Fast lookup & uniqueness enforcement for `eventCode`. |
| `events` | B-Tree | `(event_date)` | Default upcoming events feed (`WHERE event_date > NOW() ORDER BY event_date ASC`) and date-range filtering (`startDate` / `endDate`). |
| `events` | Composite B-Tree | `(category, event_date)` | Category filter combined with upcoming date sort/range. |
| `events` | B-Tree | `(ticket_price)` | Price-range queries (`minPrice` / `maxPrice`) and sorting by price. |
| `events` | B-Tree | `(venue)` | Venue filtering / prefix search. |
| `events` | B-Tree | `(name)` | Event name lookup / prefix search. |
| `bookings` | Unique Index (composite) | `(user_id, idempotency_key)` | Fast idempotent retry lookup & duplicate-booking prevention per user (`Idempotency-Key`). |
| `bookings` | Composite B-Tree | `(user_id, booked_at DESC)` | `GET /api/bookings/me` paginated user booking history ordered newest first. |
| `bookings` | Composite B-Tree | `(event_id, status)` | Checking confirmed bookings before event deletion & event-level booking counts. |

> **Search Scaling Note:** For `ILIKE '%term%'` substring searches on `events.name` and `events.venue`, standard B-Tree indexes optimize equality and prefix matching (`'term%'`), while small-to-medium catalogs scan quickly after `event_date > NOW()` pruning. If the catalog grows to tens of thousands of events, enabling `pg_trgm` GIN indexes (`CREATE EXTENSION IF NOT EXISTS pg_trgm`) is a non-breaking migration.

---

## 6. Complete Prisma Schema

Saved at [backend/prisma/schema.prisma](../backend/prisma/schema.prisma):

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  USER
  ADMIN
}

enum EventCategory {
  CONCERT
  CONFERENCE
  WORKSHOP
  SPORTS
  THEATER
  COMEDY
  FESTIVAL
  NETWORKING
  OTHER
}

enum BookingStatus {
  CONFIRMED
  CANCELLED
}

model User {
  id           String    @id @default(uuid()) @db.Uuid
  name         String    @db.VarChar(100)
  email        String    @unique @db.VarChar(255)
  passwordHash String    @map("password_hash") @db.VarChar(255)
  role         Role      @default(USER)
  bookings     Booking[]
  createdAt    DateTime  @default(now()) @map("created_at") @db.Timestamptz
  updatedAt    DateTime  @updatedAt @map("updated_at") @db.Timestamptz

  @@map("users")
}

model Event {
  id             String        @id @default(uuid()) @db.Uuid
  eventCode      String        @unique @map("event_code") @db.VarChar(50)
  name           String        @db.VarChar(150)
  venue          String        @db.VarChar(200)
  category       EventCategory
  description    String        @db.Text
  eventDate      DateTime      @map("event_date") @db.Timestamptz
  ticketPrice    Decimal       @map("ticket_price") @db.Decimal(10, 2)
  totalSeats     Int           @map("total_seats")
  availableSeats Int           @map("available_seats")
  bookings       Booking[]
  createdAt      DateTime      @default(now()) @map("created_at") @db.Timestamptz
  updatedAt      DateTime      @updatedAt @map("updated_at") @db.Timestamptz

  @@index([eventDate])
  @@index([category, eventDate])
  @@index([ticketPrice])
  @@index([venue])
  @@index([name])
  @@map("events")
}

model Booking {
  id             String        @id @default(uuid()) @db.Uuid
  userId         String        @map("user_id") @db.Uuid
  user           User          @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Cascade)
  eventId        String        @map("event_id") @db.Uuid
  event          Event         @relation(fields: [eventId], references: [id], onDelete: Restrict, onUpdate: Cascade)
  tickets        Int
  totalPrice     Decimal       @map("total_price") @db.Decimal(10, 2)
  status         BookingStatus @default(CONFIRMED)
  idempotencyKey String?       @map("idempotency_key") @db.VarChar(128)
  bookedAt       DateTime      @default(now()) @map("booked_at") @db.Timestamptz
  updatedAt      DateTime      @updatedAt @map("updated_at") @db.Timestamptz

  @@unique([userId, idempotencyKey])
  @@index([userId, bookedAt(sort: Desc)])
  @@index([eventId, status])
  @@map("bookings")
}
```

---

## 7. How Prisma Migrations Will Work

Prisma Migrate provides versioned, deterministic SQL migrations tracked in `_prisma_migrations`:

1. **Generate Initial Migration Without Applying (`--create-only`):**
   ```bash
   npx prisma migrate dev --name init --create-only
   ```
   This generates `prisma/migrations/<timestamp>_init/migration.sql` containing the `CREATE TYPE`, `CREATE TABLE`, `CREATE INDEX`, and foreign key DDL.
2. **Append Custom PostgreSQL `CHECK` Constraints:**
   Before applying, append the `ALTER TABLE ... ADD CONSTRAINT chk_*` SQL statements (from Section 4.4) directly into `migration.sql` so they are version-controlled and automatically applied in every environment (dev, test, CI, production).
3. **Apply in Development & Test:**
   - Local dev: `npx prisma migrate dev` applies pending migrations and regenerates `@prisma/client` (`npx prisma generate`).
   - Test DB: `DATABASE_URL=$DATABASE_URL_TEST npx prisma migrate deploy` ensures tests run against the exact production schema including `CHECK` constraints.
4. **Apply in Production / CI:**
   - Run `npx prisma migrate deploy` (never `migrate dev` or `db push`) during deployment—this applies committed migrations idempotently without drift prompts or data loss.
5. **Seeding (`prisma/seed.ts`):**
   - Configured in `package.json` (`"prisma": { "seed": "tsx prisma/seed.ts" }`), using `upsert` on `email` / `eventCode` to seed the initial `ADMIN` account and sample upcoming events idempotently.
   *(Note: If Prisma v7+ is installed during implementation, `datasource.url` moves from `schema.prisma` to `prisma.config.ts` while models, enums, and migration commands remain unchanged.)*

---

## 8. Potential Database Integrity Problems & Mitigations

| Integrity Problem | How It Happens | Mitigation in This Design |
|---|---|---|
| **1. Seat Overselling (Race Condition)** | Two users concurrently read `available_seats = 2` and both book `2` tickets (`2 - 2 = 0` twice or `-2`). | Row-level lock (`SELECT ... FOR UPDATE`) inside `prisma.$transaction` + `CHECK (available_seats >= 0)`. |
| **2. Double Cancellation / Inflated Seats** | User double-clicks cancel; two concurrent requests both see `CONFIRMED` and add `tickets` back twice (`available_seats > total_seats`). | Lock `bookings` row (`FOR UPDATE`), reject if `status === 'CANCELLED'`, plus `CHECK (available_seats <= total_seats)`. |
| **3. Shrinking `totalSeats` Below Booked Seats** | Admin updates `totalSeats` from `100` to `40` when `60` tickets are already sold. | Transaction locks `events`, checks `newTotalSeats >= (totalSeats - availableSeats)` (`bookedSeats`), and recalculates `availableSeats = newTotalSeats - bookedSeats`. |
| **4. Deleting an Event with Bookings (Orphan Tickets)** | Admin deletes an event that attendees already paid for / booked. | `ON DELETE RESTRICT` on `bookings.event_id` blocks deletion at DB level; service layer returns `409 Conflict` cleanly. |
| **5. Price Mutation Corrupting History** | Admin increases `ticketPrice` from `$50` to `$75` after bookings occurred; reading price dynamically would misstate what the user paid. | `bookings.total_price` persists a fixed purchase-time snapshot (`ticket_price * tickets`). |
| **6. Case-Sensitive Duplicate Emails / Codes** | `Alice@Example.com` vs `alice@example.com` bypasses standard case-sensitive `UNIQUE` index. | Normalize `email` to lowercase and `eventCode` to uppercase at the service/validation boundary (optionally backed by a functional unique index `CREATE UNIQUE INDEX users_email_lower_idx ON users (LOWER(email))` in migration SQL). |
| **7. Invalid Quantities or Negative Money via Raw Queries** | Bypassing Zod validation via scripts or bugs inserts `tickets = 0` or `ticket_price = -10`. | PostgreSQL `CHECK` constraints enforce `tickets > 0`, `ticket_price >= 0`, `total_price >= 0`. |
| **8. Timezone Ambiguity for Event Start** | Local server time vs client time causes premature or late booking/cancellation cutoffs. | All timestamps use `TIMESTAMPTZ` stored in UTC and compared against database `NOW()` inside transactions. |

---

## 9. How Transactions Protect Booking Operations

All capacity-changing operations run inside ACID PostgreSQL transactions via `prisma.$transaction(async (tx) => { ... })` using `READ COMMITTED` isolation + explicit pessimistic row locking (`SELECT ... FOR UPDATE`):

### 9.1 Atomic Ticket Booking
1. Optional pre-check for `(user_id, idempotency_key)` replays existing confirmed/cancelled bookings (`200` + `Idempotency-Replayed: true`) or rejects mismatched payloads (`409`).
2. `BEGIN` transaction with transaction-local `SELECT set_config('lock_timeout', '3000ms', true)` (maps PostgreSQL `55P03` to `503 LOCK_TIMEOUT`).
3. Execute a single-statement conditional atomic update on `events`:
   ```sql
   UPDATE events
   SET available_seats = available_seats - $1::integer, updated_at = NOW()
   WHERE id = $2::uuid
     AND event_date > NOW()
     AND available_seats >= $1::integer
     AND (ticket_price * $1::integer) <= $3::numeric(10, 2)
   RETURNING id, ticket_price;
   ```
   Simultaneous updates on the **same event** serialize cleanly on the row update without holding an earlier `FOR UPDATE` read lock across round-trips. If `0` rows match, a non-locking lookup returns `404` / `400` / `409`.
4. Compute exact snapshot `totalPrice` from `event.ticket_price * tickets` (`Prisma.Decimal`), serialize `totalPrice`, `totalPriceDecimal`, and `totalPriceCents`, and insert `bookings` (`status = 'CONFIRMED'`).
5. `COMMIT`. If a concurrent duplicate `Idempotency-Key` collides on `bookings_user_id_idempotency_key_key` (`P2002`), PostgreSQL rolls back the seat decrement and the service recovers and replays the winning booking.

### 9.2 Atomic Booking Cancellation
1. `BEGIN` transaction.
2. Lock the booking row (`SELECT id, user_id, event_id, tickets, status FROM bookings WHERE id = $1::uuid FOR UPDATE`).
3. Verify booking exists (`404`), `user_id === req.user.id` (`403 Forbidden`), and `status === 'CONFIRMED'` (`409 Conflict` if already `'CANCELLED'`).
4. Lock the parent event row (`SELECT id, event_date FROM events WHERE id = $1::uuid FOR UPDATE`).
5. Verify `event_date > NOW()` (`409 Conflict` if event already started).
6. Update `bookings.status = 'CANCELLED'` and increment `events.available_seats = available_seats + tickets`.
7. `COMMIT`. Concurrent cancel requests serialize at step 2; the second sees `status === 'CANCELLED'` and aborts without double-restoring seats.

### 9.3 Atomic Seat Addition & Event Updates
- **Add Seats:** Locks `events` (`FOR UPDATE`), verifies `event_date > NOW()`, and atomically increments both `total_seats` and `available_seats` by `additionalSeats`.
- **Deadlock Prevention:** Across the entire system, `cancelBooking` locks `bookings` then `events`, while `createBooking` / `addSeats` / `updateEvent` / `deleteEvent` only lock `events` (never `bookings`). Because no transaction ever locks `events` and then waits for a `bookings` lock, circular lock waits (deadlocks) are structurally eliminated.
