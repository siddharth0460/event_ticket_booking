import type { Request, Response } from "express";
import * as bookingService from "../services/booking.service";
import { UnauthorizedError } from "../utils/AppError";
import {
  parseIdempotencyKeyHeader,
  type BookTicketsInput,
  type GetMyBookingsQuery,
} from "../validators/booking.validator";

export async function bookTickets(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const { id: eventId } = res.locals.validatedParams as { id: string };
  const { tickets } = req.body as BookTicketsInput;
  const idempotencyKey = parseIdempotencyKeyHeader(
    req.headers["idempotency-key"]
  );

  const { booking, replayed } = await bookingService.bookEventTickets(
    req.user.id,
    eventId,
    tickets,
    idempotencyKey
  );

  if (replayed) {
    res.setHeader("Idempotency-Replayed", "true");
    res.status(200).json({
      success: true,
      data: booking,
    });
    return;
  }

  res.status(201).json({
    success: true,
    data: booking,
  });
}

export async function getMyBookings(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const query = (res.locals.validatedQuery as GetMyBookingsQuery | undefined) ?? {
    page: 1,
    limit: 20,
  };
  const result = await bookingService.getUserBookings(req.user.id, query);
  res.status(200).json({
    success: true,
    data: result.bookings,
    meta: result.meta,
  });
}

export async function cancelBooking(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const { id: bookingId } = res.locals.validatedParams as { id: string };
  const booking = await bookingService.cancelUserBooking(
    req.user.id,
    bookingId
  );

  res.status(200).json({
    success: true,
    data: booking,
  });
}
