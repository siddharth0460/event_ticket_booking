import { z } from "zod";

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

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;
