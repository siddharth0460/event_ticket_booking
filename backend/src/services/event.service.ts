import { Prisma, type Event } from "@prisma/client";
import { prisma } from "../config/prisma";
import type { PaginationMeta } from "../types/api.types";
import { BadRequestError, ConflictError, NotFoundError } from "../utils/AppError";
import type {
  CreateEventInput,
  SearchEventsQuery,
  UpdateEventInput,
} from "../validators/event.validator";

export interface EventDto {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: Event["category"];
  description: string;
  eventDate: Date;
  ticketPrice: number;
  totalSeats: number;
  availableSeats: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedEventsResult {
  events: EventDto[];
  meta: PaginationMeta;
}

interface LockedEventRow {
  id: string;
  event_date: Date;
  total_seats: number;
  available_seats: number;
}

function toEventDto(event: Event): EventDto {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    description: event.description,
    eventDate: event.eventDate,
    ticketPrice: Number(event.ticketPrice),
    totalSeats: event.totalSeats,
    availableSeats: event.availableSeats,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

async function lockEventRow(
  tx: Prisma.TransactionClient,
  eventId: string
): Promise<LockedEventRow> {
  const rows = await tx.$queryRaw<LockedEventRow[]>`
    SELECT id, event_date, total_seats, available_seats
    FROM events
    WHERE id = ${eventId}::uuid
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new NotFoundError("Event not found");
  }

  return rows[0];
}

export async function createEvent(input: CreateEventInput): Promise<EventDto> {
  const existing = await prisma.event.findUnique({
    where: { eventCode: input.eventCode },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError(`Event code "${input.eventCode}" already exists`);
  }

  try {
    const created = await prisma.event.create({
      data: {
        eventCode: input.eventCode,
        name: input.name,
        venue: input.venue,
        category: input.category,
        description: input.description,
        eventDate: input.eventDate,
        ticketPrice: new Prisma.Decimal(input.ticketPrice.toFixed(2)),
        totalSeats: input.totalSeats,
        availableSeats: input.totalSeats,
      },
    });

    return toEventDto(created);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ConflictError(`Event code "${input.eventCode}" already exists`);
    }
    throw error;
  }
}

export async function queryUpcomingEvents(
  query: SearchEventsQuery
): Promise<PaginatedEventsResult> {
  const now = new Date();
  const nameFilter = query.name ?? query.q;

  const eventDateFilter: Prisma.DateTimeFilter = { gt: now };
  if (query.startDate && query.startDate > now) {
    eventDateFilter.gte = query.startDate;
  }
  if (query.endDate) {
    eventDateFilter.lte = query.endDate;
  }

  const ticketPriceFilter: Prisma.DecimalFilter = {};
  if (query.minPrice !== undefined) {
    ticketPriceFilter.gte = new Prisma.Decimal(query.minPrice.toFixed(2));
  }
  if (query.maxPrice !== undefined) {
    ticketPriceFilter.lte = new Prisma.Decimal(query.maxPrice.toFixed(2));
  }

  const where: Prisma.EventWhereInput = {
    eventDate: eventDateFilter,
    ...(nameFilter
      ? { name: { contains: nameFilter, mode: "insensitive" } }
      : {}),
    ...(query.venue
      ? { venue: { contains: query.venue, mode: "insensitive" } }
      : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.minPrice !== undefined || query.maxPrice !== undefined
      ? { ticketPrice: ticketPriceFilter }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [events, total] = await Promise.all([
    prisma.event.findMany({
      where,
      orderBy: { [query.sortBy]: query.sortOrder },
      skip,
      take: query.limit,
    }),
    prisma.event.count({ where }),
  ]);

  return {
    events: events.map(toEventDto),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getEventById(eventId: string): Promise<EventDto> {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!event) {
    throw new NotFoundError("Event not found");
  }

  return toEventDto(event);
}

export async function updateEvent(
  eventId: string,
  input: UpdateEventInput
): Promise<EventDto> {
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const locked = await lockEventRow(tx, eventId);

      const data: Prisma.EventUpdateInput = {
        ...(input.eventCode !== undefined ? { eventCode: input.eventCode } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.venue !== undefined ? { venue: input.venue } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.eventDate !== undefined ? { eventDate: input.eventDate } : {}),
        ...(input.ticketPrice !== undefined
          ? { ticketPrice: new Prisma.Decimal(input.ticketPrice.toFixed(2)) }
          : {}),
      };

      if (input.totalSeats !== undefined) {
        const bookedSeats = locked.total_seats - locked.available_seats;
        if (input.totalSeats < bookedSeats) {
          throw new ConflictError(
            `Cannot reduce totalSeats below already booked count (${bookedSeats})`
          );
        }
        data.totalSeats = input.totalSeats;
        data.availableSeats = input.totalSeats - bookedSeats;
      }

      return tx.event.update({
        where: { id: eventId },
        data,
      });
    });

    return toEventDto(updated);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ConflictError("Event code already exists");
    }
    throw error;
  }
}

export async function deleteEvent(eventId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockEventRow(tx, eventId);

    const bookingCount = await tx.booking.count({
      where: { eventId },
    });

    if (bookingCount > 0) {
      throw new ConflictError("Cannot delete event that has existing bookings");
    }

    await tx.event.delete({
      where: { id: eventId },
    });
  });
}

const MAX_EVENT_SEATS = 100_000;

export async function addEventSeats(
  eventId: string,
  additionalSeats: number
): Promise<EventDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const locked = await lockEventRow(tx, eventId);

    if (locked.event_date.getTime() <= Date.now()) {
      throw new BadRequestError("Cannot add seats to a past or started event");
    }

    if (locked.total_seats + additionalSeats > MAX_EVENT_SEATS) {
      throw new BadRequestError(
        `Total seats cannot exceed maximum allowed capacity (${MAX_EVENT_SEATS})`
      );
    }

    return tx.event.update({
      where: { id: eventId },
      data: {
        totalSeats: { increment: additionalSeats },
        availableSeats: { increment: additionalSeats },
      },
    });
  });

  return toEventDto(updated);
}

