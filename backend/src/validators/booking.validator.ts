import { z } from "zod";
import { ValidationError } from "../utils/AppError";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export const bookTicketsSchema = z
  .object({
    tickets: z
      .number()
      .int("Ticket quantity must be a whole number")
      .min(1, "Minimum ticket quantity is 1")
      .max(100_000, "Ticket quantity exceeds maximum allowed capacity"),
  })
  .strict();

export const bookingIdParamSchema = z.object({
  id: z.string().uuid("Invalid booking ID format"),
});

export const getMyBookingsQuerySchema = z.object({
  status: z.enum(["CONFIRMED", "CANCELLED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type GetMyBookingsQuery = z.infer<typeof getMyBookingsQuerySchema>;

/**
 * Validates an optional Idempotency-Key HTTP header for safe booking retries.
 */
export function parseIdempotencyKeyHeader(
  rawHeader: string | string[] | undefined
): string | undefined {
  if (rawHeader === undefined) {
    return undefined;
  }

  if (Array.isArray(rawHeader)) {
    throw new ValidationError("Duplicate Idempotency-Key headers are not allowed");
  }

  const trimmed = rawHeader.trim();
  if (!IDEMPOTENCY_KEY_PATTERN.test(trimmed)) {
    throw new ValidationError(
      "Invalid Idempotency-Key header: must be 1 to 128 characters using letters, numbers, '.', '_', ':', or '-'"
    );
  }

  return trimmed;
}

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
