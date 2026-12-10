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
      .min(2, "Event code must be at least 2 characters")
      .max(50, "Event code must be at most 50 characters")
      .transform((value) => value.toUpperCase()),
    name: z
      .string()
      .trim()
      .min(2, "Event name must be at least 2 characters")
      .max(150, "Event name must be at most 150 characters"),
    venue: z
      .string()
      .trim()
      .min(2, "Venue must be at least 2 characters")
      .max(200, "Venue must be at most 200 characters"),
    category: normalizedCategorySchema,
    description: z
      .string()
      .trim()
      .min(5, "Description must be at least 5 characters")
      .max(2000, "Description must be at most 2000 characters"),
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
    additionalSeats: positiveSeatsSchema,
  })
  .strict();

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
    if (data.startDate && Number.isNaN(data.startDate.getTime())) {
      ctx.addIssue({
        code: "custom",
        path: ["startDate"],
        message: "Invalid startDate",
      });
    }
    if (data.endDate && Number.isNaN(data.endDate.getTime())) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "Invalid endDate",
      });
    }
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
