import { BookingStatus, Prisma, type Booking } from "@prisma/client";
import { prisma } from "../config/prisma";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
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

interface LockedBookingEventRow {
  id: string;
  ticket_price: Prisma.Decimal;
  available_seats: number;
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

/**
 * Books tickets inside an ACID PostgreSQL transaction protected by a row-level
 * FOR UPDATE lock on the target event to eliminate concurrent overselling.
 */
export async function bookEventTickets(
  userId: string,
  eventId: string,
  tickets: number
): Promise<BookingDto> {
  const createdBooking = await prisma.$transaction(async (tx) => {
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
