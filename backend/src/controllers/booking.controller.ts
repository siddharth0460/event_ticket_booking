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
