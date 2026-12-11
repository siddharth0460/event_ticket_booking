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

describe("Booking History & Cancellation API Integration", () => {
  let ownerToken: string;
  let ownerId: string;
  let otherUserToken: string;
  let adminToken: string;

  beforeEach(async () => {
    await resetDatabase();
    const owner = await createAuthenticatedUser(Role.USER);
    const otherUser = await createAuthenticatedUser(Role.USER);
    const admin = await createAuthenticatedUser(Role.ADMIN);

    ownerToken = owner.token;
    ownerId = owner.user.id;
    otherUserToken = otherUser.token;
    adminToken = admin.token;
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  describe("GET /api/bookings/me", () => {
    it("rejects unauthenticated requests (401)", async () => {
      const response = await request(app).get("/api/bookings/me");
      expect(response.status).toBe(401);
    });

    it("retrieves only the authenticated user's bookings with event details and excludes other users' bookings", async () => {
      const event1 = await createSampleEvent({
        eventCode: "EVT-HIST-1",
        name: "Jazz Evening",
        venue: "Blue Note Hall",
        ticketPrice: "40.00",
        totalSeats: 50,
      });
      const event2 = await createSampleEvent({
        eventCode: "EVT-HIST-2",
        name: "Tech Conf",
        venue: "Convention Center",
        ticketPrice: "100.00",
        totalSeats: 100,
      });

      await request(app)
        .post(`/api/events/${event1.id}/book`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ tickets: 2 })
        .expect(201);

      await request(app)
        .post(`/api/events/${event2.id}/book`)
        .set("Authorization", `Bearer ${otherUserToken}`)
        .send({ tickets: 3 })
        .expect(201);

      const ownerRes = await request(app)
        .get("/api/bookings/me")
        .set("Authorization", `Bearer ${ownerToken}`);

      expect(ownerRes.status).toBe(200);
      expect(ownerRes.body.success).toBe(true);
      expect(ownerRes.body.data).toHaveLength(1);
      expect(ownerRes.body.meta).toEqual({
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1,
      });
      expect(ownerRes.body.data[0]).toMatchObject({
        userId: ownerId,
        tickets: 2,
        totalPrice: 80,
        totalPriceDecimal: "80.00",
        totalPriceCents: 8000,
        status: BookingStatus.CONFIRMED,
        event: {
          id: event1.id,
          name: "Jazz Evening",
          venue: "Blue Note Hall",
          ticketPriceDecimal: "40.00",
          ticketPriceCents: 4000,
        },
      });
      expect(ownerRes.body.data[0].id).toEqual(expect.any(String));
      expect(ownerRes.body.data[0].bookedAt).toEqual(expect.any(String));
      expect(ownerRes.body.data[0].event.eventDate).toEqual(expect.any(String));
    });

    it("supports page, limit, and status pagination on GET /api/bookings/me", async () => {
      const event = await createSampleEvent({
        eventCode: "EVT-PAG-1",
        ticketPrice: "19.99",
        totalSeats: 50,
      });

      const bookingIds: string[] = [];
      for (let i = 0; i < 3; i += 1) {
        const res = await request(app)
          .post(`/api/events/${event.id}/book`)
          .set("Authorization", `Bearer ${ownerToken}`)
          .send({ tickets: 1 })
          .expect(201);
        bookingIds.push(res.body.data.id as string);
      }

      await request(app)
        .post(`/api/bookings/${bookingIds[0]}/cancel`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);

      const page1 = await request(app)
        .get("/api/bookings/me?page=1&limit=2")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);

      expect(page1.body.data).toHaveLength(2);
      expect(page1.body.meta).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      const page2 = await request(app)
        .get("/api/bookings/me?page=2&limit=2")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);

      expect(page2.body.data).toHaveLength(1);
      expect(page2.body.meta).toEqual({
        page: 2,
        limit: 2,
        total: 3,
        totalPages: 2,
      });

      const confirmedOnly = await request(app)
        .get("/api/bookings/me?status=CONFIRMED")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);

      expect(confirmedOnly.body.data).toHaveLength(2);
      expect(confirmedOnly.body.meta.total).toBe(2);

      await request(app)
        .get("/api/bookings/me?page=0&limit=100")
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(400);
    });
  });

  describe("POST /api/bookings/:id/cancel", () => {
    it("rejects unauthenticated cancellation (401)", async () => {
      const response = await request(app).post(
        "/api/bookings/00000000-0000-4000-8000-000000000000/cancel"
      );
      expect(response.status).toBe(401);
    });

    it("successfully cancels an upcoming confirmed booking, updates status to CANCELLED, and restores seats", async () => {
      const event = await createSampleEvent({
        eventCode: "EVT-CAN-1",
        totalSeats: 20,
        availableSeats: 20,
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ tickets: 4 })
        .expect(201);

      const bookingId = bookRes.body.data.id as string;

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${ownerToken}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.success).toBe(true);
      expect(cancelRes.body.data).toMatchObject({
        id: bookingId,
        status: BookingStatus.CANCELLED,
        tickets: 4,
      });

      const dbBooking = await getTestPrisma().booking.findUnique({
        where: { id: bookingId },
      });
      expect(dbBooking?.status).toBe(BookingStatus.CANCELLED);

      const dbEvent = await getTestPrisma().event.findUnique({
        where: { id: event.id },
      });
      expect(dbEvent?.availableSeats).toBe(20);
    });

    it("prevents non-owner USER and ADMIN from cancelling another user's booking (403)", async () => {
      const event = await createSampleEvent({
        eventCode: "EVT-CAN-OWN",
        totalSeats: 20,
        availableSeats: 20,
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ tickets: 2 })
        .expect(201);

      const bookingId = bookRes.body.data.id as string;

      const otherUserRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${otherUserToken}`);
      expect(otherUserRes.status).toBe(403);

      const adminRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(403);

      const dbEvent = await getTestPrisma().event.findUnique({
        where: { id: event.id },
      });
      expect(dbEvent?.availableSeats).toBe(18);
    });

    it("returns 400 for malformed booking UUID and 404 for a nonexistent booking", async () => {
      const badUuidRes = await request(app)
        .post("/api/bookings/not-a-uuid/cancel")
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(badUuidRes.status).toBe(400);

      const response = await request(app)
        .post("/api/bookings/00000000-0000-4000-8000-000000000000/cancel")
        .set("Authorization", `Bearer ${ownerToken}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("rejects cancellation after event has already started (409) without changing seats or status", async () => {
      const event = await createSampleEvent({
        eventCode: "EVT-CAN-STARTED",
        totalSeats: 10,
        availableSeats: 10,
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ tickets: 3 })
        .expect(201);

      const bookingId = bookRes.body.data.id as string;

      // Move event start time into the past to simulate event already started
      await getTestPrisma().event.update({
        where: { id: event.id },
        data: { eventDate: new Date(Date.now() - 60_000) },
      });

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${ownerToken}`);

      expect(cancelRes.status).toBe(409);

      const dbBooking = await getTestPrisma().booking.findUnique({
        where: { id: bookingId },
      });
      expect(dbBooking?.status).toBe(BookingStatus.CONFIRMED);

      const dbEvent = await getTestPrisma().event.findUnique({
        where: { id: event.id },
      });
      expect(dbEvent?.availableSeats).toBe(7);
    });

    it("rejects duplicate cancellation (409) and never restores seats twice", async () => {
      const event = await createSampleEvent({
        eventCode: "EVT-CAN-DUP",
        totalSeats: 10,
        availableSeats: 10,
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ tickets: 3 })
        .expect(201);

      const bookingId = bookRes.body.data.id as string;

      await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);

      const secondCancel = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${ownerToken}`);

      expect(secondCancel.status).toBe(409);

      const dbEvent = await getTestPrisma().event.findUnique({
        where: { id: event.id },
      });
      expect(dbEvent?.availableSeats).toBe(10);
    });

    it("CONCURRENCY TEST: concurrent cancellation attempts succeed exactly once and restore seats once", async () => {
      const event = await createSampleEvent({
        eventCode: "EVT-CAN-CONC",
        totalSeats: 10,
        availableSeats: 10,
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ tickets: 4 })
        .expect(201);

      const bookingId = bookRes.body.data.id as string;

      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          request(app)
            .post(`/api/bookings/${bookingId}/cancel`)
            .set("Authorization", `Bearer ${ownerToken}`)
        )
      );

      const succeeded = responses.filter((res) => res.status === 200);
      const conflicted = responses.filter((res) => res.status === 409);

      expect(succeeded).toHaveLength(1);
      expect(conflicted).toHaveLength(4);

      const dbEvent = await getTestPrisma().event.findUnique({
        where: { id: event.id },
      });
      expect(dbEvent?.availableSeats).toBe(10);
    });

    it("rolls back booking cancellation if seat restoration fails mid-transaction", async () => {
      const event = await createSampleEvent({
        eventCode: "EVT-CAN-ROLLBACK",
        totalSeats: 10,
        availableSeats: 10,
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ tickets: 2 })
        .expect(201);

      const bookingId = bookRes.body.data.id as string;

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
                if (prop === "event") {
                  return {
                    update: () => {
                      throw new Error("Simulated DB failure restoring seats");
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
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${ownerToken}`);

      txSpy.mockRestore();

      expect(response.status).toBe(500);

      const dbBooking = await getTestPrisma().booking.findUnique({
        where: { id: bookingId },
      });
      expect(dbBooking?.status).toBe(BookingStatus.CONFIRMED);

      const dbEvent = await getTestPrisma().event.findUnique({
        where: { id: event.id },
      });
      expect(dbEvent?.availableSeats).toBe(8);
    });
  });
});
