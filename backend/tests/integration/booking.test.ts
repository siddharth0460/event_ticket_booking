import { afterAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { BookingStatus, Role } from "@prisma/client";
import request from "supertest";
import app from "../../src/app";
import { prisma } from "../../src/config/prisma";
import {
  disconnectTestDatabase,
  getTestPrisma,
  resetDatabase,
} from "../utils/db";
import { createAuthenticatedUser, createSampleEvent } from "../utils/factories";

describe("Ticket Booking Engine — POST /api/events/:id/book", () => {
  let userToken: string;
  let userId: string;
  let adminToken: string;

  beforeEach(async () => {
    await resetDatabase();
    const user = await createAuthenticatedUser(Role.USER);
    const admin = await createAuthenticatedUser(Role.ADMIN);
    userToken = user.token;
    userId = user.user.id;
    adminToken = admin.token;
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it("1 & 12 & 14. creates a single-ticket booking, decrements availableSeats, and stores exact totalPrice", async () => {
    const event = await createSampleEvent({
      eventCode: "EVT-BOOK-1",
      ticketPrice: "49.99",
      totalSeats: 10,
      availableSeats: 10,
    });

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      userId,
      eventId: event.id,
      tickets: 1,
      totalPrice: 49.99,
      status: BookingStatus.CONFIRMED,
    });
    expect(response.body.data.id).toEqual(expect.any(String));
    expect(response.body.data.bookedAt).toEqual(expect.any(String));

    const updatedEvent = await getTestPrisma().event.findUnique({
      where: { id: event.id },
    });
    expect(updatedEvent?.availableSeats).toBe(9);
  });

  it("2 & 12 & 14. creates a multiple-ticket booking and computes totalPrice accurately without float drift", async () => {
    const event = await createSampleEvent({
      eventCode: "EVT-BOOK-MULTI",
      ticketPrice: "49.99",
      totalSeats: 10,
      availableSeats: 10,
    });

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      tickets: 3,
      totalPrice: 149.97,
      status: BookingStatus.CONFIRMED,
    });

    const updatedEvent = await getTestPrisma().event.findUnique({
      where: { id: event.id },
    });
    expect(updatedEvent?.availableSeats).toBe(7);
  });

  it("3. rejects booking with zero tickets (400)", async () => {
    const event = await createSampleEvent({ totalSeats: 10 });

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 0 });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it("4. rejects booking with negative tickets (400)", async () => {
    const event = await createSampleEvent({ totalSeats: 10 });

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: -2 });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it("5. rejects booking with decimal ticket quantity (400)", async () => {
    const event = await createSampleEvent({ totalSeats: 10 });

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1.5 });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it("6 & 13. rejects booking exceeding available seats (409) and preserves seat availability", async () => {
    const event = await createSampleEvent({
      totalSeats: 5,
      availableSeats: 2,
    });

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(response.status).toBe(409);
    expect(response.body.success).toBe(false);

    const dbEvent = await getTestPrisma().event.findUnique({
      where: { id: event.id },
    });
    expect(dbEvent?.availableSeats).toBe(2);

    const bookingsCount = await getTestPrisma().booking.count({
      where: { eventId: event.id },
    });
    expect(bookingsCount).toBe(0);
  });

  it("7. rejects booking a nonexistent event (404)", async () => {
    const nonexistentId = "00000000-0000-4000-8000-000000000000";

    const response = await request(app)
      .post(`/api/events/${nonexistentId}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  it("8. rejects booking a past event (400) and leaves seats unchanged", async () => {
    const pastEvent = await createSampleEvent({
      eventDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
      totalSeats: 10,
      availableSeats: 10,
    });

    const response = await request(app)
      .post(`/api/events/${pastEvent.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);

    const dbEvent = await getTestPrisma().event.findUnique({
      where: { id: pastEvent.id },
    });
    expect(dbEvent?.availableSeats).toBe(10);
  });

  it("9. rejects booking an already-started event (400)", async () => {
    const startedEvent = await createSampleEvent({
      eventDate: new Date(Date.now() - 1000),
      totalSeats: 10,
      availableSeats: 10,
    });

    const response = await request(app)
      .post(`/api/events/${startedEvent.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it("10. rejects unauthenticated booking requests (401)", async () => {
    const event = await createSampleEvent({ totalSeats: 10 });

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .send({ tickets: 1 });

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("11. rolls back seat decrement if booking persistence fails mid-transaction", async () => {
    const event = await createSampleEvent({
      totalSeats: 10,
      availableSeats: 10,
    });

    const originalTransaction = prisma.$transaction.bind(prisma);
    const txSpy = jest
      .spyOn(prisma, "$transaction")
      .mockImplementationOnce(async (fn: unknown) => {
        if (typeof fn !== "function") {
          throw new Error("Expected interactive transaction callback");
        }
        return originalTransaction(async (tx) => {
          const wrappedTx = new Proxy(tx, {
            get(target, prop, receiver) {
              if (prop === "booking") {
                return {
                  create: () => {
                    throw new Error("Simulated DB failure during booking insert");
                  },
                };
              }
              return Reflect.get(target, prop, receiver);
            },
          });
          return (fn as (client: typeof tx) => Promise<unknown>)(wrappedTx);
        });
      });

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 4 });

    txSpy.mockRestore();

    expect(response.status).toBe(500);

    const dbEvent = await getTestPrisma().event.findUnique({
      where: { id: event.id },
    });
    expect(dbEvent?.availableSeats).toBe(10);

    const bookingsCount = await getTestPrisma().booking.count({
      where: { eventId: event.id },
    });
    expect(bookingsCount).toBe(0);
  });

  it("15. preserves the original booking totalPrice even after Admin updates event ticketPrice", async () => {
    const event = await createSampleEvent({
      eventCode: "EVT-PRICE-LOCK",
      ticketPrice: "40.00",
      totalSeats: 20,
      availableSeats: 20,
    });

    const bookRes = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 2 })
      .expect(201);

    const bookingId = bookRes.body.data.id as string;
    expect(bookRes.body.data.totalPrice).toBe(80);

    // Admin increases event ticket price to 95.00
    await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ticketPrice: 95 })
      .expect(200);

    const persistedBooking = await getTestPrisma().booking.findUnique({
      where: { id: bookingId },
    });
    expect(Number(persistedBooking?.totalPrice)).toBe(80);
  });

  it("16 & 17. CONCURRENCY TEST: 10 simultaneous users booking 2 tickets each on a 5-seat event -> 2 succeed, 8 fail, 1 seat left, no negative seats", async () => {
    const event = await createSampleEvent({
      eventCode: "EVT-CONCURRENT-5",
      ticketPrice: "35.00",
      totalSeats: 5,
      availableSeats: 5,
    });

    const users = await Promise.all(
      Array.from({ length: 10 }, () => createAuthenticatedUser(Role.USER))
    );

    const responses = await Promise.all(
      users.map(({ token }) =>
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set("Authorization", `Bearer ${token}`)
          .send({ tickets: 2 })
      )
    );

    const succeeded = responses.filter((res) => res.status === 201);
    const failed = responses.filter((res) => res.status === 409);

    expect(succeeded).toHaveLength(2);
    expect(failed).toHaveLength(8);
    expect(succeeded.length + failed.length).toBe(10);

    const dbEvent = await getTestPrisma().event.findUnique({
      where: { id: event.id },
    });
    expect(dbEvent?.availableSeats).toBe(1);
    expect(dbEvent!.availableSeats).toBeGreaterThanOrEqual(0);

    const dbBookings = await getTestPrisma().booking.findMany({
      where: { eventId: event.id },
    });
    expect(dbBookings).toHaveLength(2);
    for (const booking of dbBookings) {
      expect(booking.tickets).toBe(2);
      expect(booking.status).toBe(BookingStatus.CONFIRMED);
      expect(Number(booking.totalPrice)).toBe(70);
    }
  });
});
