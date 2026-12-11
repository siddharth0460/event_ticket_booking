import { afterAll, beforeEach, describe, expect, it } from "@jest/globals";
import { BookingStatus, EventCategory, Prisma, Role } from "@prisma/client";
import {
  disconnectTestDatabase,
  getTestPrisma,
  resetDatabase,
} from "../utils/db";
import { createAuthenticatedUser, createSampleEvent } from "../utils/factories";

describe("PostgreSQL Schema Constraints & Referential Integrity", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it("enforces unique user email constraint at the database level", async () => {
    const prisma = getTestPrisma();
    await prisma.user.create({
      data: {
        name: "First User",
        email: "unique@test.local",
        passwordHash: "hash-1",
        role: Role.USER,
      },
    });

    await expect(
      prisma.user.create({
        data: {
          name: "Duplicate User",
          email: "unique@test.local",
          passwordHash: "hash-2",
          role: Role.USER,
        },
      })
    ).rejects.toThrow(/Unique constraint/i);
  });

  it("enforces unique eventCode constraint at the database level", async () => {
    await createSampleEvent({ eventCode: "EVT-UNIQUE-1" });

    await expect(
      createSampleEvent({ eventCode: "EVT-UNIQUE-1" })
    ).rejects.toThrow(/Unique constraint/i);
  });

  it("enforces foreign key integrity and ON DELETE RESTRICT on users and events with bookings", async () => {
    const prisma = getTestPrisma();
    const { user } = await createAuthenticatedUser(Role.USER);
    const event = await createSampleEvent({ eventCode: "EVT-FK-1" });

    // Rejects booking pointing to nonexistent user or event
    await expect(
      prisma.booking.create({
        data: {
          userId: "00000000-0000-4000-8000-000000000000",
          eventId: event.id,
          tickets: 1,
          totalPrice: new Prisma.Decimal("50.00"),
          status: BookingStatus.CONFIRMED,
        },
      })
    ).rejects.toThrow();

    await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: event.id,
        tickets: 2,
        totalPrice: new Prisma.Decimal("100.00"),
        status: BookingStatus.CONFIRMED,
      },
    });

    // Cannot delete user or event referenced by a booking (ON DELETE RESTRICT)
    await expect(
      prisma.user.delete({ where: { id: user.id } })
    ).rejects.toThrow();

    await expect(
      prisma.event.delete({ where: { id: event.id } })
    ).rejects.toThrow();
  });

  it("enforces PostgreSQL CHECK constraints for positive tickets, valid capacity, non-negative seats, and non-negative money", async () => {
    const prisma = getTestPrisma();
    const { user } = await createAuthenticatedUser(Role.USER);
    const event = await createSampleEvent({
      eventCode: "EVT-CHK-1",
      totalSeats: 10,
      availableSeats: 10,
    });

    // Negative ticket_price rejected by CHECK
    await expect(
      prisma.$executeRaw`
        INSERT INTO events (id, event_code, name, venue, category, description, event_date, ticket_price, total_seats, available_seats, updated_at)
        VALUES (gen_random_uuid(), 'CHK-PRICE', 'Bad', 'Hall', 'OTHER', 'Desc', NOW() + interval '1 day', -1.00, 10, 10, NOW())
      `
    ).rejects.toThrow(/chk_events_ticket_price_non_negative/);

    // Non-positive total_seats rejected by CHECK
    await expect(
      prisma.$executeRaw`
        INSERT INTO events (id, event_code, name, venue, category, description, event_date, ticket_price, total_seats, available_seats, updated_at)
        VALUES (gen_random_uuid(), 'CHK-CAP', 'Bad', 'Hall', 'OTHER', 'Desc', NOW() + interval '1 day', 10.00, 0, 0, NOW())
      `
    ).rejects.toThrow(/chk_events_total_seats_positive/);

    // Negative available_seats rejected by CHECK
    await expect(
      prisma.$executeRaw`
        UPDATE events SET available_seats = -1 WHERE id = ${event.id}::uuid
      `
    ).rejects.toThrow(/chk_events_available_seats_non_negative/);

    // available_seats > total_seats rejected by CHECK
    await expect(
      prisma.$executeRaw`
        UPDATE events SET available_seats = 11 WHERE id = ${event.id}::uuid
      `
    ).rejects.toThrow(/chk_events_available_lte_total/);

    // Non-positive booking tickets rejected by CHECK
    await expect(
      prisma.$executeRaw`
        INSERT INTO bookings (id, user_id, event_id, tickets, total_price, status, updated_at)
        VALUES (gen_random_uuid(), ${user.id}::uuid, ${event.id}::uuid, 0, 0.00, 'CONFIRMED', NOW())
      `
    ).rejects.toThrow(/chk_bookings_tickets_positive/);

    // Negative booking total_price rejected by CHECK
    await expect(
      prisma.$executeRaw`
        INSERT INTO bookings (id, user_id, event_id, tickets, total_price, status, updated_at)
        VALUES (gen_random_uuid(), ${user.id}::uuid, ${event.id}::uuid, 1, -5.00, 'CONFIRMED', NOW())
      `
    ).rejects.toThrow(/chk_bookings_total_price_non_negative/);

    // Verify original event row remains untouched and valid
    const freshEvent = await prisma.event.findUnique({
      where: { id: event.id },
    });
    expect(freshEvent?.category).toBe(EventCategory.CONFERENCE);
    expect(freshEvent?.availableSeats).toBe(10);
  });
});
