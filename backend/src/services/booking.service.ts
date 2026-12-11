import {
  BookingStatus,
  EventCategory,
  Prisma,
  type Booking,
} from "@prisma/client";
import { prisma } from "../config/prisma";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../utils/AppError";

export interface BookingDto {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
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
  };
}

interface LockedBookingEventRow {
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

function toBookingDto(booking: Booking): BookingDto {
  return {
    id: booking.id,
    userId: booking.userId,
    eventId: booking.eventId,
    tickets: booking.tickets,
    totalPrice: Number(booking.totalPrice),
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

const MAX_BOOKING_TOTAL = new Prisma.Decimal("99999999.99");

export async function bookEventTickets(
  userId: string,
  eventId: string,
  tickets: number
): Promise<BookingDto> {
  const createdBooking = await prisma.$transaction(async (tx) => {
    const userExists = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!userExists) {
      throw new UnauthorizedError("Authenticated user account no longer exists");
    }

    const lockedEvents = await tx.$queryRaw<LockedBookingEventRow[]>`
      SELECT
        id,
        ticket_price,
        available_seats,
        (event_date <= NOW()) AS has_started
      FROM events
      WHERE id = ${eventId}::uuid
      FOR UPDATE
    `;

    if (lockedEvents.length === 0) {
      throw new NotFoundError("Event not found");
    }

    const eventRow = lockedEvents[0];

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

    const totalPrice = calculateTotalPrice(eventRow.ticket_price, tickets);
    if (totalPrice.greaterThan(MAX_BOOKING_TOTAL)) {
      throw new BadRequestError("Booking total exceeds maximum supported amount");
    }

    await tx.event.update({
      where: { id: eventId },
      data: {
        availableSeats: { decrement: tickets },
      },
    });

    return tx.booking.create({
      data: {
        userId,
        eventId,
        tickets,
        totalPrice,
        status: BookingStatus.CONFIRMED,
      },
    });
  });

  return toBookingDto(createdBooking);
}

export async function getUserBookings(
  userId: string
): Promise<BookingWithEventDto[]> {
  const bookings = await prisma.booking.findMany({
    where: { userId },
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
    orderBy: { bookedAt: "desc" },
  });

  return bookings.map((booking) => ({
    ...toBookingDto(booking),
    event: {
      ...booking.event,
      ticketPrice: Number(booking.event.ticketPrice),
    },
  }));
}

export async function cancelUserBooking(
  userId: string,
  bookingId: string
): Promise<BookingDto> {
  const cancelledBooking = await prisma.$transaction(async (tx) => {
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
  });

  return toBookingDto(cancelledBooking);
}
