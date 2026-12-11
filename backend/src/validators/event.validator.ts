import { EventCategory } from "@prisma/client";
import { z } from "zod";

const categoryValues = Object.values(EventCategory) as [
  EventCategory,
  ...EventCategory[],
];

const normalizedCategorySchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(z.enum(categoryValues));

const futureDateSchema = z.coerce
  .date()
  .refine((date) => !Number.isNaN(date.getTime()), {
    message: "Invalid event date",
  })
  .refine((date) => date.getTime() > Date.now(), {
    message: "Event date must be in the future",
  });

const ticketPriceSchema = z
  .number()
  .finite("Ticket price must be a finite number")
  .min(0, "Ticket price cannot be negative")
  .max(999_999.99, "Ticket price exceeds maximum supported price")
  .refine((value) => Math.abs(Math.round(value * 100) - value * 100) < 1e-6, {
    message: "Ticket price can have at most 2 decimal places",
  });

const positiveSeatsSchema = z
  .number()
  .int("Seat count must be a whole number")
  .min(1, "Seat count must be at least 1")
  .max(100_000, "Seat count exceeds maximum allowed capacity");

export const createEventSchema = z
  .object({
    eventCode: z
      .string()
      .trim()
      .min(2)
      .max(50)
      .transform((value) => value.toUpperCase()),
    name: z.string().trim().min(2).max(150),
    venue: z.string().trim().min(2).max(200),
    category: normalizedCategorySchema,
    description: z.string().trim().min(5).max(2000),
    eventDate: futureDateSchema,
    ticketPrice: ticketPriceSchema,
    totalSeats: positiveSeatsSchema,
  })
  .strict();

export const updateEventSchema = createEventSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const addSeatsSchema = z
  .object({
    seats: positiveSeatsSchema.optional(),
    additionalSeats: positiveSeatsSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasSeats = data.seats !== undefined;
    const hasAdditionalSeats = data.additionalSeats !== undefined;

    if (!hasSeats && !hasAdditionalSeats) {
      ctx.addIssue({
        code: "custom",
        path: ["seats"],
        message: "Either seats or additionalSeats is required",
      });
      return;
    }

    if (hasSeats && hasAdditionalSeats && data.seats !== data.additionalSeats) {
      ctx.addIssue({
        code: "custom",
        path: ["seats"],
        message:
          "Conflicting seat counts provided: seats and additionalSeats must match when both are supplied",
      });
    }
  })
  .transform((data) => ({
    additionalSeats: (data.seats ?? data.additionalSeats) as number,
  }));

export const eventIdParamSchema = z.object({
  id: z.string().uuid("Invalid event ID format"),
});

export const searchEventsQuerySchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    q: z.string().trim().min(1).optional(),
    venue: z.string().trim().min(1).optional(),
    category: normalizedCategorySchema.optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    minPrice: z.coerce.number().finite().min(0).optional(),
    maxPrice: z.coerce.number().finite().min(0).optional(),
    sortBy: z
      .enum(["eventDate", "ticketPrice", "createdAt"])
      .default("eventDate"),
    sortOrder: z.enum(["asc", "desc"]).default("asc"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .superRefine((data, ctx) => {
    if (
      data.startDate &&
      data.endDate &&
      data.startDate.getTime() > data.endDate.getTime()
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["startDate"],
        message: "startDate cannot be after endDate",
      });
    }
    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.minPrice > data.maxPrice
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["minPrice"],
        message: "minPrice cannot be greater than maxPrice",
      });
    }
  });

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type AddSeatsInput = z.infer<typeof addSeatsSchema>;
export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;

