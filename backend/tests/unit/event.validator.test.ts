import { describe, expect, it } from "@jest/globals";
import {
  addSeatsSchema,
  createEventSchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from "../../src/validators/event.validator";

describe("Event Zod Validators (unit)", () => {
  const futureIso = new Date(Date.now() + 86_400_000).toISOString();

  it("normalizes eventCode and category on valid createEventSchema input", () => {
    const parsed = createEventSchema.parse({
      eventCode: " evt-2027-01 ",
      name: "Tech Summit",
      venue: "Convention Center",
      category: "conference",
      description: "Annual architecture summit.",
      eventDate: futureIso,
      ticketPrice: 49.99,
      totalSeats: 100,
    });

    expect(parsed.eventCode).toBe("EVT-2027-01");
    expect(parsed.category).toBe("CONFERENCE");
    expect(parsed.totalSeats).toBe(100);
  });

  it("rejects past eventDate, negative ticketPrice, and invalid totalSeats", () => {
    const pastResult = createEventSchema.safeParse({
      eventCode: "EVT-PAST",
      name: "Past Event",
      venue: "Hall",
      category: "CONCERT",
      description: "Valid description here",
      eventDate: "2020-01-01T00:00:00.000Z",
      ticketPrice: 10,
      totalSeats: 10,
    });
    expect(pastResult.success).toBe(false);

    const negPriceResult = createEventSchema.safeParse({
      eventCode: "EVT-NEG",
      name: "Negative Price",
      venue: "Hall",
      category: "CONCERT",
      description: "Valid description here",
      eventDate: futureIso,
      ticketPrice: -1,
      totalSeats: 10,
    });
    expect(negPriceResult.success).toBe(false);

    const badSeatsResult = createEventSchema.safeParse({
      eventCode: "EVT-SEATS",
      name: "Bad Seats",
      venue: "Hall",
      category: "CONCERT",
      description: "Valid description here",
      eventDate: futureIso,
      ticketPrice: 10,
      totalSeats: 0,
    });
    expect(badSeatsResult.success).toBe(false);
  });

  it("rejects inverted date/price ranges in searchEventsQuerySchema", () => {
    const badPriceRange = searchEventsQuerySchema.safeParse({
      minPrice: "100",
      maxPrice: "50",
    });
    expect(badPriceRange.success).toBe(false);

    const badDateRange = searchEventsQuerySchema.safeParse({
      startDate: "2027-06-10T00:00:00.000Z",
      endDate: "2027-06-01T00:00:00.000Z",
    });
    expect(badDateRange.success).toBe(false);
  });

  it("requires positive integer seats or additionalSeats in addSeatsSchema, rejects conflicts/missing, and allows updateEventSchema non-empty", () => {
    expect(addSeatsSchema.safeParse({ additionalSeats: 0 }).success).toBe(false);
    expect(addSeatsSchema.safeParse({ additionalSeats: 1.5 }).success).toBe(false);
    expect(addSeatsSchema.safeParse({ additionalSeats: 25 }).success).toBe(true);
    expect(addSeatsSchema.parse({ seats: 50 })).toEqual({ additionalSeats: 50 });
    expect(addSeatsSchema.parse({ seats: 25, additionalSeats: 25 })).toEqual({
      additionalSeats: 25,
    });
    expect(addSeatsSchema.safeParse({}).success).toBe(false);
    expect(
      addSeatsSchema.safeParse({ seats: 50, additionalSeats: 20 }).success
    ).toBe(false);
    expect(addSeatsSchema.safeParse({ seats: "50" }).success).toBe(false);
    expect(updateEventSchema.safeParse({}).success).toBe(false);
  });

  it("handles 2-decimal ticket prices accurately and rejects 3+ decimals", () => {
    const valid = createEventSchema.safeParse({
      eventCode: "EVT-DEC",
      name: "Decimal Price Event",
      venue: "Hall",
      category: "CONCERT",
      description: "Valid description here",
      eventDate: futureIso,
      ticketPrice: 19.99,
      totalSeats: 10,
    });
    expect(valid.success).toBe(true);

    const invalid = createEventSchema.safeParse({
      eventCode: "EVT-DEC-BAD",
      name: "Bad Decimal Event",
      venue: "Hall",
      category: "CONCERT",
      description: "Valid description here",
      eventDate: futureIso,
      ticketPrice: 19.999,
      totalSeats: 10,
    });
    expect(invalid.success).toBe(false);
  });
});
