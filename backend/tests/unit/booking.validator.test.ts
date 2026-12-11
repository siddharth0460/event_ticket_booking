import { describe, expect, it } from "@jest/globals";
import { bookTicketsSchema } from "../../src/validators/booking.validator";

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
});
