import type { Request, Response } from "express";

/**
 * Responds with service health status.
 */
export function getHealth(_req: Request, res: Response): void {
  res.status(200).json({
    status: "ok",
    message: "Event Booking API is running",
  });
}
