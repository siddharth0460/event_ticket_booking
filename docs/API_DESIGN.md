# Event Ticket Booking System — API Design Specification

> **Status:** Design Specification (No Application Code Generated)  
> **Related Documents:** [PROJECT_PLAN.md](./PROJECT_PLAN.md) | [DATABASE_DESIGN.md](./DATABASE_DESIGN.md)

---

## 1. API Conventions

- **Base URL:** `/api` (e.g., `http://localhost:5000/api`)
- **Content-Type:** `application/json` for all requests and responses
- **Timestamps:** ISO 8601 UTC strings (e.g., `"2026-12-20T18:30:00.000Z"`)
- **IDs:** UUID v4 strings
- **Authentication:** `Authorization: Bearer <jwt_token>`
- **Monetary Values:** Decimal numbers with up to 2 decimal places (e.g., `49.99`, `0`).

### Standard Success Envelope
- Single resource / action:
```json
{
  "success": true,
  "data": { }
}
```
- Paginated collection:
```json
{
  "success": true,
  "data": [ ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 42,
    "totalPages": 5
  }
}
```

### Standard Error Envelope
```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Insufficient seats available for this event",
    "details": [
      { "field": "tickets", "message": "Requested 5 tickets, but only 2 remain" }
    ]
  }
}
```
*(Note: `details` is omitted when not applicable. The existing `GET /api/health` endpoint preserves its starter format `{ "status": "ok", "message": "Event Booking API is running" }`.)*

### Standard HTTP Status Codes
| Status | Meaning |
|---|---|
| `200 OK` | Successful read, update, login, or cancellation |
| `201 Created` | Resource successfully created (register, create event, create booking) |
| `400 Bad Request` | Zod validation error, malformed UUID, invalid query range, or past-event boundary violation |
| `401 Unauthorized` | Missing, malformed, expired, or invalid JWT; invalid login credentials |
| `403 Forbidden` | Authenticated user lacks required role (`ADMIN`) or resource ownership |
| `404 Not Found` | Resource (`event`, `booking`, `user`) does not exist |
| `409 Conflict` | Duplicate email, insufficient seats, already cancelled booking, shrinking seats below booked count, deleting event with confirmed bookings |
| `429 Too Many Requests` | Rate limit exceeded on auth endpoints |
| `500 Internal Server Error` | Unexpected server error |

---

## 2. Endpoint Summary

| Endpoint | Method | Auth Required | Role / Ownership | Description |
|---|---|---|---|---|
| `/api/health` | `GET` | No | Public | Service health check |
| `/api/auth/register` | `POST` | No | Public | Register a `USER` account |
| `/api/auth/login` | `POST` | No | Public | Login and obtain JWT |
| `/api/auth/me` | `GET` | Yes | `USER` / `ADMIN` | Get current user profile |
| `/api/events` | `GET` | Optional | Public (Admin may pass `includePast`) | Search & list events |
| `/api/events/:id` | `GET` | No | Public | Get single event details |
| `/api/events` | `POST` | Yes | `ADMIN` | Create a new event |
| `/api/events/:id` | `PATCH` | Yes | `ADMIN` | Update event details |
| `/api/events/:id/seats` | `PATCH` | Yes | `ADMIN` | Add seats to an existing event |
| `/api/events/:id` | `DELETE` | Yes | `ADMIN` | Delete an event |
| `/api/bookings` | `POST` | Yes | `USER` / `ADMIN` | Book tickets for an event |
| `/api/bookings` | `GET` | Yes | Owner (`req.user.id`) | List authenticated user's bookings |
| `/api/bookings/:id` | `GET` | Yes | Owner or `ADMIN` | Get single booking details |
| `/api/bookings/:id/cancel` | `PATCH` | Yes | Booking Owner only | Cancel booking & restore seats |

---

## 3. Health Endpoint

### `GET /api/health`
Already implemented in `backend/src/app.ts`.
- **Auth:** Public
- **Response `200 OK`:**
```json
{
  "status": "ok",
  "message": "Event Booking API is running"
}
```

---

## 4. Authentication Endpoints

### 4.1 `POST /api/auth/register`
Registers a new customer account. Always assigns `role: "USER"`. Rejects any unknown field (including `role`) via strict Zod validation.

- **Auth:** Public
- **Request Body:**
```json
{
  "name": "Alice Johnson",
  "email": "alice@example.com",
  "password": "StrongPassword123!"
}
```
- **Validation Rules (Zod `.strict()`):**
  - `name`: trimmed string, `2–100` chars
  - `email`: trimmed, lowercased, valid email format, max `255` chars
  - `password`: string, `8–100` chars (must include at least 1 letter and 1 number)
  - Unknown keys (e.g., `role`) -> rejected with `400 VALIDATION_ERROR`
- **Responses:**
  - `201 Created`:
    ```json
    {
      "success": true,
      "data": {
        "user": {
          "id": "b6d1b642-2f43-4e20-b6f8-0c54d1b7d311",
          "name": "Alice Johnson",
          "email": "alice@example.com",
          "role": "USER",
          "createdAt": "2026-12-11T10:00:00.000Z"
        },
        "token": "<jwt_token>"
      }
    }
    ```
  - `400 Bad Request`: Invalid input or disallowed `role` field.
  - `409 Conflict`: Email already registered.

---

### 4.2 `POST /api/auth/login`
Authenticates an existing `USER` or `ADMIN` and returns a signed JWT.

- **Auth:** Public
- **Request Body:**
```json
{
  "email": "alice@example.com",
  "password": "StrongPassword123!"
}
```
- **Validation Rules:**
  - `email`: trimmed, lowercased, valid email
  - `password`: non-empty string
- **Responses:**
  - `200 OK`:
    ```json
    {
      "success": true,
      "data": {
        "user": {
          "id": "b6d1b642-2f43-4e20-b6f8-0c54d1b7d311",
          "name": "Alice Johnson",
          "email": "alice@example.com",
          "role": "USER",
          "createdAt": "2026-12-11T10:00:00.000Z"
        },
        "token": "<jwt_token>"
      }
    }
    ```
  - `400 Bad Request`: Malformed payload.
  - `401 Unauthorized`: Generic message `"Invalid email or password"` (prevents email enumeration).

---

### 4.3 `GET /api/auth/me`
Returns the profile of the currently authenticated user.

- **Auth:** Required (`Bearer <token>`)
- **Responses:**
  - `200 OK`:
    ```json
    {
      "success": true,
      "data": {
        "id": "b6d1b642-2f43-4e20-b6f8-0c54d1b7d311",
        "name": "Alice Johnson",
        "email": "alice@example.com",
        "role": "USER",
        "createdAt": "2026-12-11T10:00:00.000Z"
      }
    }
    ```
  - `401 Unauthorized`: Missing/invalid/expired JWT.

---

## 5. Event Management Endpoints

### 5.1 `GET /api/events`
Lists and filters events. By default returns **only upcoming events** (`eventDate > NOW()`).

- **Auth:** Optional (`ADMIN` may pass `includePast=true` to inspect past events for management; non-admins passing `includePast=true` are ignored or rejected—proposed: silently enforce `eventDate > NOW()` for non-admins or return `403` if `includePast=true` without `ADMIN`).
- **Query Parameters:**
  - `q` (string, optional): Case-insensitive partial match against event `name`
  - `venue` (string, optional): Case-insensitive partial match against `venue`
  - `category` (string, optional): Case-insensitive match normalized to `EventCategory` enum (`CONCERT`, `CONFERENCE`, `WORKSHOP`, `SPORTS`, `THEATER`, `COMEDY`, `FESTIVAL`, `NETWORKING`, `OTHER`)
  - `startDate` (ISO 8601 date/datetime, optional): Events with `eventDate >= startDate`
  - `endDate` (ISO 8601 date/datetime, optional): Events with `eventDate <= endDate`
  - `minPrice` (number >= 0, optional): Events with `ticketPrice >= minPrice`
  - `maxPrice` (number >= 0, optional): Events with `ticketPrice <= maxPrice`
  - `includePast` (`"true"` | `"false"`, optional, default `"false"`): Admin-only toggle
  - `sortBy` (`"eventDate"` | `"ticketPrice"` | `"createdAt"`, default `"eventDate"`)
  - `sortOrder` (`"asc"` | `"desc"`, default `"asc"`)
  - `page` (int >= 1, default `1`)
  - `limit` (int 1–50, default `10`)
- **Validation Rules:**
  - If both `startDate` and `endDate` are provided: `startDate <= endDate`
  - If both `minPrice` and `maxPrice` are provided: `minPrice <= maxPrice`
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": "e1a2b3c4-1111-4222-8333-444455556666",
      "eventCode": "EVT-2026-DEVCONF",
      "name": "DevConf India 2026",
      "description": "Annual engineering conference covering distributed systems and AI.",
      "venue": "Bengaluru International Convention Centre",
      "category": "CONFERENCE",
      "eventDate": "2026-12-28T09:00:00.000Z",
      "ticketPrice": 79.99,
      "totalSeats": 300,
      "availableSeats": 145,
      "createdAt": "2026-12-10T12:00:00.000Z",
      "updatedAt": "2026-12-11T08:00:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
}
```
- **Error Responses:**
  - `400 Bad Request`: Invalid date/price format or inverted range (`minPrice > maxPrice`, `startDate > endDate`).

---

### 5.2 `GET /api/events/:id`
Returns full details for a single event.

- **Auth:** Public
- **Path Params:** `id` (UUID)
- **Responses:**
  - `200 OK`: `{ "success": true, "data": { ...event } }`
  - `400 Bad Request`: Invalid UUID format
  - `404 Not Found`: Event does not exist

---

### 5.3 `POST /api/events`
Creates a new upcoming event. `availableSeats` is automatically initialized to `totalSeats`.

- **Auth:** Required (`ADMIN` only)
- **Request Body:**
```json
{
  "eventCode": "EVT-2026-DEVCONF",
  "name": "DevConf India 2026",
  "description": "Annual engineering conference covering distributed systems and AI.",
  "venue": "Bengaluru International Convention Centre",
  "category": "CONFERENCE",
  "eventDate": "2026-12-28T09:00:00.000Z",
  "ticketPrice": 79.99,
  "totalSeats": 300
}
```
- **Validation Rules:**
  - `eventCode`: trimmed, uppercased string, `3–50` chars, unique
  - `name`: trimmed string, `3–150` chars
  - `description`: trimmed string, `10–2000` chars
  - `venue`: trimmed string, `2–200` chars
  - `category`: valid `EventCategory` enum (`CONCERT`, `CONFERENCE`, `WORKSHOP`, `SPORTS`, `THEATER`, `COMEDY`, `FESTIVAL`, `NETWORKING`, `OTHER`)
  - `eventDate`: valid ISO 8601 datetime strictly in the future (`eventDate > NOW()`)
  - `ticketPrice`: finite number `>= 0` with at most 2 decimal places
  - `totalSeats`: integer `>= 1` (max e.g. `100000`)
- **Responses:**
  - `201 Created`: `{ "success": true, "data": { ...createdEvent } }`
  - `400 Bad Request`: Validation failure (e.g., past `eventDate`, negative `ticketPrice`, invalid `category`, non-integer `totalSeats`)
  - `401 Unauthorized` / `403 Forbidden`
  - `409 Conflict`: `eventCode` already exists

---

### 5.4 `PATCH /api/events/:id`
Updates one or more fields of an existing event.

- **Auth:** Required (`ADMIN` only)
- **Path Params:** `id` (UUID)
- **Request Body (at least one field required):**
```json
{
  "name": "DevConf India 2026 — Updated",
  "venue": "KTPO Whitefield, Bengaluru",
  "ticketPrice": 89.99,
  "eventDate": "2026-12-29T09:00:00.000Z"
}
```
- **Business & Validation Rules:**
  - Supports updating `eventCode`, `name`, `description`, `venue`, `category`, `eventDate`, `ticketPrice`, and optionally `totalSeats`.
  - If `eventDate` is updated, it must be in the future (`> NOW()`).
  - If `totalSeats` is updated directly inside the transaction:
    - Let `bookedSeats = existing.totalSeats - existing.availableSeats`.
    - If `newTotalSeats < bookedSeats` -> reject with `409 Conflict`.
    - Otherwise `newAvailableSeats = newTotalSeats - bookedSeats`.
- **Responses:**
  - `200 OK`: `{ "success": true, "data": { ...updatedEvent } }`
  - `400 Bad Request`: Empty body or invalid field values
  - `401 Unauthorized` / `403 Forbidden`
  - `404 Not Found`: Event not found
  - `409 Conflict`: Reducing `totalSeats` below already booked count or duplicate `eventCode`

---

### 5.5 `PATCH /api/events/:id/seats`
Dedicated endpoint for Admins to add seats to an existing upcoming event atomically.

- **Auth:** Required (`ADMIN` only)
- **Path Params:** `id` (UUID)
- **Request Body:**
```json
{
  "additionalSeats": 50
}
```
- **Validation & Business Rules:**
  - `additionalSeats`: positive integer (`>= 1`)
  - Event must exist and be upcoming (`eventDate > NOW()`)
  - Atomically executes `totalSeats += additionalSeats` and `availableSeats += additionalSeats` inside a transaction (`SELECT ... FOR UPDATE`).
- **Responses:**
  - `200 OK`: `{ "success": true, "data": { ...updatedEvent } }`
  - `400 Bad Request`: Non-positive or non-integer `additionalSeats`, or event already started/passed
  - `401 Unauthorized` / `403 Forbidden`
  - `404 Not Found`: Event not found

---

### 5.6 `DELETE /api/events/:id`
Deletes an event if no bookings exist.

- **Auth:** Required (`ADMIN` only)
- **Path Params:** `id` (UUID)
- **Business Rules:**
  - Checks inside transaction whether any `Booking` exists for `eventId` (enforced by `ON DELETE RESTRICT` on `bookings.event_id`).
  - If bookings exist -> **`409 Conflict`** (`"Cannot delete event with existing bookings"`).
  - If zero bookings exist -> deletes the event cleanly.
- **Responses:**
  - `200 OK`: `{ "success": true, "data": { "message": "Event deleted successfully", "id": "..." } }`
  - `401 Unauthorized` / `403 Forbidden`
  - `404 Not Found`: Event not found
  - `409 Conflict`: Event has existing bookings

---

## 6. Ticket Booking & Cancellation Endpoints

### 6.1 `POST /api/bookings`
Books tickets for an upcoming event atomically.

- **Auth:** Required (`USER` or `ADMIN`)
- **Request Body:**
```json
{
  "eventId": "e1a2b3c4-1111-4222-8333-444455556666",
  "tickets": 2
}
```
- **Validation Rules:**
  - `eventId`: valid UUID
  - `tickets`: positive integer (`>= 1`)
- **Transactional Guarantees:**
  - Locks the event row (`FOR UPDATE`).
  - Rejects if event missing (`404`), `eventDate <= NOW()` (`400`), or `availableSeats < tickets` (`409`).
  - Decrements `availableSeats` by `tickets`, computes `totalPrice` from `event.ticketPrice * tickets`, inserts `Booking` (`status = 'CONFIRMED'`).
- **Responses:**
  - `201 Created`:
    ```json
    {
      "success": true,
      "data": {
        "id": "9f8e7d6c-5555-4444-8333-222211110000",
        "userId": "b6d1b642-2f43-4e20-b6f8-0c54d1b7d311",
        "eventId": "e1a2b3c4-1111-4222-8333-444455556666",
        "tickets": 2,
        "totalPrice": 159.98,
        "status": "CONFIRMED",
        "bookedAt": "2026-12-11T10:15:00.000Z",
        "updatedAt": "2026-12-11T10:15:00.000Z",
        "event": {
          "id": "e1a2b3c4-1111-4222-8333-444455556666",
          "eventCode": "EVT-2026-DEVCONF",
          "name": "DevConf India 2026",
          "venue": "Bengaluru International Convention Centre",
          "eventDate": "2026-12-28T09:00:00.000Z",
          "ticketPrice": 79.99
        }
      }
    }
    ```
  - `400 Bad Request`: Invalid `tickets` (`0`, `-1`, `1.5`) or past/started event.
  - `401 Unauthorized`: Not authenticated.
  - `404 Not Found`: Event does not exist.
  - `409 Conflict`: Requested `tickets` exceeds `availableSeats`.

---

### 6.2 `GET /api/bookings`
Lists all bookings belonging to the authenticated user (most recent first), including event summary details.

- **Auth:** Required (`USER` or `ADMIN`)
- **Query Parameters:**
  - `status` (`"CONFIRMED"` | `"CANCELLED"`, optional)
  - `page` (int >= 1, default `1`)
  - `limit` (int 1–50, default `10`)
- **Response `200 OK`:**
```json
{
  "success": true,
  "data": [
    {
      "id": "9f8e7d6c-5555-4444-8333-222211110000",
      "tickets": 2,
      "totalPrice": 159.98,
      "status": "CONFIRMED",
      "bookedAt": "2026-12-11T10:15:00.000Z",
      "updatedAt": "2026-12-11T10:15:00.000Z",
      "event": {
        "id": "e1a2b3c4-1111-4222-8333-444455556666",
        "eventCode": "EVT-2026-DEVCONF",
        "name": "DevConf India 2026",
        "venue": "Bengaluru International Convention Centre",
        "category": "CONFERENCE",
        "eventDate": "2026-12-28T09:00:00.000Z",
        "ticketPrice": 79.99
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
}
```

---

### 6.3 `GET /api/bookings/:id`
Fetches a single booking with ownership check.

- **Auth:** Required (`USER` or `ADMIN`)
- **Path Params:** `id` (UUID)
- **Authorization:** Returns `403 Forbidden` if `booking.userId !== req.user.id` (unless `req.user.role === 'ADMIN'` for support inspection, or strictly owner-only).
- **Responses:**
  - `200 OK`: `{ "success": true, "data": { ...bookingWithEvent } }`
  - `403 Forbidden`: Caller is not the booking owner
  - `404 Not Found`: Booking does not exist

---

### 6.4 `PATCH /api/bookings/:id/cancel`
Cancels an existing confirmed booking and restores the reserved seats back to the event.

- **Auth:** Required (Booking Owner only)
- **Path Params:** `id` (UUID)
- **Request Body:** None required (`{}` optional)
- **Business & Transactional Rules:**
  1. Lock booking row (`FOR UPDATE`). If missing -> `404 Not Found`.
  2. Verify `booking.userId === req.user.id`. If not -> `403 Forbidden`.
  3. Verify `booking.status === 'CONFIRMED'`. If `'CANCELLED'` -> `409 Conflict` (`"Booking is already cancelled"`).
  4. Lock event row (`FOR UPDATE`). Verify `event.eventDate > NOW()`. If `<= NOW()` -> `409 Conflict` (`"Cannot cancel booking after event has started"`).
  5. Update booking (`status = 'CANCELLED'`) and increment `event.availableSeats += booking.tickets`.
- **Responses:**
  - `200 OK`:
    ```json
    {
      "success": true,
      "data": {
        "id": "9f8e7d6c-5555-4444-8333-222211110000",
        "userId": "b6d1b642-2f43-4e20-b6f8-0c54d1b7d311",
        "eventId": "e1a2b3c4-1111-4222-8333-444455556666",
        "tickets": 2,
        "totalPrice": 159.98,
        "status": "CANCELLED",
        "bookedAt": "2026-12-11T10:15:00.000Z",
        "updatedAt": "2026-12-11T11:00:00.000Z"
      }
    }
    ```
  - `400 Bad Request`: Invalid UUID
  - `401 Unauthorized`: Not authenticated
  - `403 Forbidden`: Caller does not own the booking
  - `404 Not Found`: Booking does not exist
  - `409 Conflict`: Booking already cancelled or event has already started
