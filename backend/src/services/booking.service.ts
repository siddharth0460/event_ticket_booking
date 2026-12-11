import {
  BookingStatus,
  EventCategory,
  Prisma,
  type Booking,
} from "@prisma/client";
import { prisma } from "../config/prisma";
import type { PaginationMeta } from "../types/api.types";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
} from "../utils/AppError";
import type { GetMyBookingsQuery } from "../validators/booking.validator";

export interface BookingDto {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  totalPriceDecimal: string;
  totalPriceCents: number;
  status: BookingStatus;
  bookedAt: Date;
  updatedAt: Date;
}

export interface BookingWithEventDto extends BookingDto {
  event: {
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    category: EventCategory;
    eventDate: Date;
    ticketPrice: number;
    ticketPriceDecimal: string;
    ticketPriceCents: number;
  };
}

export interface PaginatedBookingsResult {
  bookings: BookingWithEventDto[];
  meta: PaginationMeta;
}

interface UpdatedBookingEventRow {
  id: string;
  ticket_price: Prisma.Decimal;
}

interface BookingEventFailureRow {
  id: string;
  ticket_price: Prisma.Decimal;
  available_seats: number;
  has_started: boolean;
}

interface LockedBookingRow {
  id: string;
  user_id: string;
  event_id: string;
  tickets: number;
  status: BookingStatus;
}

interface LockedEventTimingRow {
  id: string;
  has_started: boolean;
}

function toDecimalString(value: Prisma.Decimal | number | string): string {
  return new Prisma.Decimal(value).toFixed(2);
}

function toCents(value: Prisma.Decimal | number | string): number {
  return Number(new Prisma.Decimal(value).mul(100).toFixed(0));
}

function toBookingDto(booking: Booking): BookingDto {
  return {
    id: booking.id,
    userId: booking.userId,
    eventId: booking.eventId,
    tickets: booking.tickets,
    totalPrice: Number(booking.totalPrice),
    totalPriceDecimal: toDecimalString(booking.totalPrice),
    totalPriceCents: toCents(booking.totalPrice),
    status: booking.status,
    bookedAt: booking.bookedAt,
    updatedAt: booking.updatedAt,
  };
}

function calculateTotalPrice(
  unitPrice: Prisma.Decimal,
  tickets: number
): Prisma.Decimal {
  return new Prisma.Decimal(new Prisma.Decimal(unitPrice).mul(tickets).toFixed(2));
}

export interface BookEventTicketsResult {
  booking: BookingDto;
  replayed: boolean;
}

export interface BookingTransactionOptions {
  lockTimeoutMs?: number;
}

const MAX_BOOKING_TOTAL = new Prisma.Decimal("99999999.99");
const DEFAULT_LOCK_TIMEOUT_MS = 3000;
const TRANSACTION_MAX_WAIT_MS = 5000;
const TRANSACTION_TIMEOUT_MS = 10000;

function isLockTimeoutError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2010") {
    const meta = err.meta as { code?: string; message?: string } | undefined;
    if (meta?.code === "55P03") {
      return true;
    }
    if (
      typeof meta?.message === "string" &&
      meta.message.toLowerCase().includes("lock timeout")
    ) {
      return true;
    }
  }
  return (
    err instanceof Error &&
    err.message.toLowerCase().includes("lock timeout")
  );
}

async function runBookingTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: BookingTransactionOptions
): Promise<T> {
  const rawTimeout = options?.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
  const lockTimeoutMs =
    Number.isInteger(rawTimeout) && rawTimeout > 0
      ? rawTimeout
      : DEFAULT_LOCK_TIMEOUT_MS;

  try {
    return await prisma.$transaction(
      async (tx) => {
        // Bound row-lock wait time per transaction so flash-sale spikes fail fast.
        await tx.$executeRaw`SELECT set_config('lock_timeout', ${`${lockTimeoutMs}ms`}, true)`;
        return fn(tx);
      },
      {
        maxWait: TRANSACTION_MAX_WAIT_MS,
        timeout: TRANSACTION_TIMEOUT_MS,
      }
    );
  } catch (err: unknown) {
    if (isLockTimeoutError(err)) {
      throw new ServiceUnavailableError(
        "High booking traffic right now. Please try again shortly.",
        "LOCK_TIMEOUT"
      );
    }
    throw err;
  }
}

async function throwBookingPreconditionError(
  tx: Prisma.TransactionClient,
  eventId: string,
  tickets: number
): Promise<never> {
  const rows = await tx.$queryRaw<BookingEventFailureRow[]>`
    SELECT
      id,
      ticket_price,
      available_seats,
      (event_date <= NOW()) AS has_started
    FROM events
    WHERE id = ${eventId}::uuid
  `;

  if (rows.length === 0) {
    throw new NotFoundError("Event not found");
  }

  const eventRow = rows[0];

  if (eventRow.has_started) {
    throw new BadRequestError(
      "Cannot book tickets for a past or already-started event"
    );
  }

  if (eventRow.available_seats < tickets) {
    throw new ConflictError(
      `Insufficient seats available. Requested ${tickets}, remaining ${eventRow.available_seats}`
    );
  }

  throw new BadRequestError("Booking total exceeds maximum supported amount");
}

function assertIdempotentPayloadMatches(
  existing: Booking,
  eventId: string,
  tickets: number
): void {
  if (existing.eventId !== eventId || existing.tickets !== tickets) {
    throw new ConflictError(
      "Idempotency-Key has already been used with a different booking request"
    );
  }
}

export async function bookEventTickets(
  userId: string,
  eventId: string,
  tickets: number,
  idempotencyKey?: string,
  options?: BookingTransactionOptions
): Promise<BookEventTicketsResult> {
  if (idempotencyKey !== undefined) {
    const existing = await prisma.booking.findUnique({
      where: {
        userId_idempotencyKey: { userId, idempotencyKey },
      },
    });
    if (existing) {
      assertIdempotentPayloadMatches(existing, eventId, tickets);
      return { booking: toBookingDto(existing), replayed: true };
    }
  }

  try {
    const result = await runBookingTransaction(async (tx) => {
      const userExists = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });

      if (!userExists) {
        throw new UnauthorizedError(
          "Authenticated user account no longer exists"
        );
      }

      if (idempotencyKey !== undefined) {
        const existingInTx = await tx.booking.findUnique({
          where: {
            userId_idempotencyKey: { userId, idempotencyKey },
          },
        });
        if (existingInTx) {
          assertIdempotentPayloadMatches(existingInTx, eventId, tickets);
          return { booking: existingInTx, replayed: true };
        }
      }

      // Single conditional UPDATE acquires the row lock only for the seat decrement + insert.
      const updatedEvents = await tx.$queryRaw<UpdatedBookingEventRow[]>`
        UPDATE events
        SET
          available_seats = available_seats - ${tickets}::integer,
          updated_at = NOW()
        WHERE id = ${eventId}::uuid
          AND event_date > NOW()
          AND available_seats >= ${tickets}::integer
          AND (ticket_price * ${tickets}::integer) <= ${MAX_BOOKING_TOTAL}::numeric(10, 2)
        RETURNING id, ticket_price
      `;

      if (updatedEvents.length === 0) {
        return throwBookingPreconditionError(tx, eventId, tickets);
      }

      const totalPrice = calculateTotalPrice(
        updatedEvents[0].ticket_price,
        tickets
      );

      const createdBooking = await tx.booking.create({
        data: {
          userId,
          eventId,
          tickets,
          totalPrice,
          status: BookingStatus.CONFIRMED,
          ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
        },
      });

      return { booking: createdBooking, replayed: false };
    }, options);

    return {
      booking: toBookingDto(result.booking),
      replayed: result.replayed,
    };
  } catch (err: unknown) {
    if (
      idempotencyKey !== undefined &&
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const existingAfterRace = await prisma.booking.findUnique({
        where: {
          userId_idempotencyKey: { userId, idempotencyKey },
        },
      });
      if (existingAfterRace) {
        assertIdempotentPayloadMatches(existingAfterRace, eventId, tickets);
        return { booking: toBookingDto(existingAfterRace), replayed: true };
      }
    }
    throw err;
  }
}

export async function getUserBookings(
  userId: string,
  query: GetMyBookingsQuery = { page: 1, limit: 20 }
): Promise<PaginatedBookingsResult> {
  const { page, limit, status } = query;
  const where: Prisma.BookingWhereInput = {
    userId,
    ...(status ? { status } : {}),
  };

  const [total, bookings] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      include: {
        event: {
          select: {
            id: true,
            eventCode: true,
            name: true,
            venue: true,
            category: true,
            eventDate: true,
            ticketPrice: true,
          },
        },
      },
      orderBy: [{ bookedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return {
    bookings: bookings.map((booking) => ({
      ...toBookingDto(booking),
      event: {
        ...booking.event,
        ticketPrice: Number(booking.event.ticketPrice),
        ticketPriceDecimal: toDecimalString(booking.event.ticketPrice),
        ticketPriceCents: toCents(booking.event.ticketPrice),
      },
    })),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function cancelUserBooking(
  userId: string,
  bookingId: string,
  options?: BookingTransactionOptions
): Promise<BookingDto> {
  const cancelledBooking = await runBookingTransaction(async (tx) => {
    // Lock booking first, then event (consistent lock order across the codebase).
    const lockedBookings = await tx.$queryRaw<LockedBookingRow[]>`
      SELECT id, user_id, event_id, tickets, status
      FROM bookings
      WHERE id = ${bookingId}::uuid
      FOR UPDATE
    `;

    if (lockedBookings.length === 0) {
      throw new NotFoundError("Booking not found");
    }

    const bookingRow = lockedBookings[0];

    if (bookingRow.user_id !== userId) {
      throw new ForbiddenError("Only the booking owner can cancel this booking");
    }

    if (bookingRow.status !== BookingStatus.CONFIRMED) {
      throw new ConflictError("Booking is already cancelled");
    }

    const lockedEvents = await tx.$queryRaw<LockedEventTimingRow[]>`
      SELECT id, (event_date <= NOW()) AS has_started
      FROM events
      WHERE id = ${bookingRow.event_id}::uuid
      FOR UPDATE
    `;

    if (lockedEvents.length === 0) {
      throw new NotFoundError("Associated event not found");
    }

    if (lockedEvents[0].has_started) {
      throw new ConflictError("Cannot cancel booking after event has started");
    }

    const updatedBooking = await tx.booking.update({
      where: { id: bookingId },
      data: { status: BookingStatus.CANCELLED },
    });

    await tx.event.update({
      where: { id: bookingRow.event_id },
      data: {
        availableSeats: { increment: bookingRow.tickets },
      },
    });

    return updatedBooking;
  }, options);

  return toBookingDto(cancelledBooking);
}
