import { describe, expect, it } from "@jest/globals";
import { ValidationError } from "../../src/utils/AppError";
import {
  bookTicketsSchema,
  getMyBookingsQuerySchema,
  parseIdempotencyKeyHeader,
} from "../../src/validators/booking.validator";

describe("Booking Zod Validators (unit)", () => {
  it("accepts positive integer ticket quantities", () => {
    expect(bookTicketsSchema.parse({ tickets: 1 })).toEqual({ tickets: 1 });
    expect(bookTicketsSchema.parse({ tickets: 4 })).toEqual({ tickets: 4 });
  });

  it("rejects zero, negative, decimal, string, and missing ticket quantities", () => {
    expect(bookTicketsSchema.safeParse({ tickets: 0 }).success).toBe(false);
    expect(bookTicketsSchema.safeParse({ tickets: -2 }).success).toBe(false);
    expect(bookTicketsSchema.safeParse({ tickets: 1.5 }).success).toBe(false);
    expect(bookTicketsSchema.safeParse({ tickets: "2" }).success).toBe(false);
    expect(bookTicketsSchema.safeParse({}).success).toBe(false);
  });

  it("validates optional Idempotency-Key headers", () => {
    expect(parseIdempotencyKeyHeader(undefined)).toBeUndefined();
    expect(
      parseIdempotencyKeyHeader("  req_123e4567-e89b-12d3-a456-426614174000  ")
    ).toBe("req_123e4567-e89b-12d3-a456-426614174000");

    expect(() => parseIdempotencyKeyHeader("")).toThrow(ValidationError);
    expect(() => parseIdempotencyKeyHeader("has space")).toThrow(
      ValidationError
    );
    expect(() => parseIdempotencyKeyHeader("a".repeat(129))).toThrow(
      ValidationError
    );
    expect(() => parseIdempotencyKeyHeader(["k1", "k2"])).toThrow(
      ValidationError
    );
  });

  it("validates GET /api/bookings/me query pagination and status filters", () => {
    expect(getMyBookingsQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
    });

    expect(
      getMyBookingsQuerySchema.parse({
        page: "2",
        limit: "10",
        status: "CONFIRMED",
      })
    ).toEqual({
      page: 2,
      limit: 10,
      status: "CONFIRMED",
    });

    expect(getMyBookingsQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(getMyBookingsQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(
      getMyBookingsQuerySchema.safeParse({ status: "PENDING" }).success
    ).toBe(false);
  });
});
