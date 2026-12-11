import type { Request, Response } from "express";
import * as bookingService from "../services/booking.service";
import { UnauthorizedError } from "../utils/AppError";
import type { BookTicketsInput } from "../validators/booking.validator";

export async function bookTickets(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const { id: eventId } = res.locals.validatedParams as { id: string };
  const { tickets } = req.body as BookTicketsInput;

  const booking = await bookingService.bookEventTickets(
    req.user.id,
    eventId,
    tickets
  );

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

  const bookings = await bookingService.getUserBookings(req.user.id);
  res.status(200).json({
    success: true,
    data: bookings,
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
