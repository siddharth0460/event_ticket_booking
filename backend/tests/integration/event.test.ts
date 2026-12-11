import { afterAll, beforeEach, describe, expect, it } from "@jest/globals";
import { BookingStatus, EventCategory, Prisma, Role } from "@prisma/client";
import request from "supertest";
import app from "../../src/app";
import {
  disconnectTestDatabase,
  getTestPrisma,
  resetDatabase,
} from "../utils/db";
import { createAuthenticatedUser, createSampleEvent } from "../utils/factories";

function daysFromNowIso(days: number): string {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return date.toISOString();
}

describe("Event Management API Integration", () => {
  let adminToken: string;
  let userToken: string;
  let userId: string;

  beforeEach(async () => {
    await resetDatabase();
    const admin = await createAuthenticatedUser(Role.ADMIN);
    const user = await createAuthenticatedUser(Role.USER);
    adminToken = admin.token;
    userToken = user.token;
    userId = user.user.id;
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  describe("POST /api/events", () => {
    const validEventPayload = {
      eventCode: "EVT-2027-CONF",
      name: "Architecture Summit 2027",
      venue: "Bengaluru International Centre",
      category: "CONFERENCE",
      description: "Full-day backend architecture conference.",
      eventDate: daysFromNowIso(30),
      ticketPrice: 99.5,
      totalSeats: 150,
    };

    it("1. allows ADMIN to create an event and initializes availableSeats = totalSeats", async () => {
      const response = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(validEventPayload);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        eventCode: "EVT-2027-CONF",
        name: "Architecture Summit 2027",
        venue: "Bengaluru International Centre",
        category: "CONFERENCE",
        ticketPrice: 99.5,
        totalSeats: 150,
        availableSeats: 150,
      });
    });

    it("2. prevents normal USER from creating an event (403) and rejects unauthenticated requests (401)", async () => {
      const unauthRes = await request(app)
        .post("/api/events")
        .send(validEventPayload);
      expect(unauthRes.status).toBe(401);

      const userRes = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${userToken}`)
        .send(validEventPayload);
      expect(userRes.status).toBe(403);
      expect(userRes.body.success).toBe(false);
    });

    it("3. rejects duplicate eventCode (including case variations) with 409", async () => {
      await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(validEventPayload)
        .expect(201);

      const dupRes = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          ...validEventPayload,
          eventCode: "evt-2027-conf",
        });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.success).toBe(false);
    });

    it("4. rejects invalid or past event dates with 400", async () => {
      const malformedRes = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...validEventPayload, eventDate: "not-a-date" });
      expect(malformedRes.status).toBe(400);

      const pastRes = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...validEventPayload, eventDate: "2020-05-01T10:00:00.000Z" });
      expect(pastRes.status).toBe(400);
    });

    it("5. rejects negative ticketPrice with 400", async () => {
      const response = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...validEventPayload, ticketPrice: -25 });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("6. rejects invalid totalSeats (zero, negative, or non-integer) with 400", async () => {
      for (const badSeats of [0, -10, 12.5]) {
        const res = await request(app)
          .post("/api/events")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ ...validEventPayload, totalSeats: badSeats });
        expect(res.status).toBe(400);
      }
    });
  });

  describe("GET /api/events & GET /api/events/search", () => {
    beforeEach(async () => {
      // Past event (must not appear in upcoming listings)
      await createSampleEvent({
        eventCode: "EVT-PAST",
        name: "Past Rock Show",
        venue: "Old Stadium",
        category: EventCategory.CONCERT,
        eventDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        ticketPrice: "40.00",
      });

      await createSampleEvent({
        eventCode: "EVT-JAZZ",
        name: "Midnight Jazz Night",
        venue: "Blue Note Mumbai",
        category: EventCategory.CONCERT,
        eventDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        ticketPrice: "50.00",
      });

      await createSampleEvent({
        eventCode: "EVT-TS",
        name: "TypeScript Deep Dive",
        venue: "Pune Tech Park",
        category: EventCategory.WORKSHOP,
        eventDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        ticketPrice: "120.00",
      });

      await createSampleEvent({
        eventCode: "EVT-FREE",
        name: "Open Source Meetup",
        venue: "Bengaluru Hub",
        category: EventCategory.NETWORKING,
        eventDate: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
        ticketPrice: "0.00",
      });
    });

    it("7. lists only upcoming events sorted by eventDate ascending with pagination metadata", async () => {
      const unauth = await request(app).get("/api/events");
      expect(unauth.status).toBe(401);

      const response = await request(app)
        .get("/api/events?page=1&limit=2")
        .set("Authorization", `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.meta).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(response.body.data[0].eventCode).toBe("EVT-JAZZ");
      expect(response.body.data[1].eventCode).toBe("EVT-TS");
    });

    it("8. searches upcoming events by name (case-insensitive) without colliding with /:id", async () => {
      const response = await request(app)
        .get("/api/events/search?name=jazz")
        .set("Authorization", `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].eventCode).toBe("EVT-JAZZ");
    });

    it("9. searches upcoming events by venue", async () => {
      const response = await request(app)
        .get("/api/events/search?venue=pune")
        .set("Authorization", `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].eventCode).toBe("EVT-TS");
    });

    it("10. searches upcoming events by category", async () => {
      const response = await request(app)
        .get("/api/events/search?category=workshop")
        .set("Authorization", `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].eventCode).toBe("EVT-TS");
    });

    it("11. searches upcoming events by date range and rejects inverted date ranges", async () => {
      const start = daysFromNowIso(10);
      const end = daysFromNowIso(20);

      const response = await request(app)
        .get(`/api/events/search?startDate=${start}&endDate=${end}`)
        .set("Authorization", `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].eventCode).toBe("EVT-TS");

      const invalidRange = await request(app)
        .get(`/api/events/search?startDate=${end}&endDate=${start}`)
        .set("Authorization", `Bearer ${userToken}`);
      expect(invalidRange.status).toBe(400);
    });

    it("12. searches upcoming events by price range and rejects invalid price ranges", async () => {
      const response = await request(app)
        .get("/api/events/search?minPrice=40&maxPrice=100")
        .set("Authorization", `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].eventCode).toBe("EVT-JAZZ");

      const invalidPrice = await request(app)
        .get("/api/events/search?minPrice=100&maxPrice=20")
        .set("Authorization", `Bearer ${userToken}`);
      expect(invalidPrice.status).toBe(400);
    });

    it("returns empty data array with total=0 when search has no matches, and fetches single event by id", async () => {
      const emptySearch = await request(app)
        .get("/api/events/search?name=NonexistentEventXYZ")
        .set("Authorization", `Bearer ${userToken}`);
      expect(emptySearch.status).toBe(200);
      expect(emptySearch.body.data).toEqual([]);
      expect(emptySearch.body.meta.total).toBe(0);

      const listRes = await request(app)
        .get("/api/events")
        .set("Authorization", `Bearer ${userToken}`)
        .expect(200);
      const firstId = listRes.body.data[0].id as string;

      const detailRes = await request(app)
        .get(`/api/events/${firstId}`)
        .set("Authorization", `Bearer ${userToken}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.id).toBe(firstId);

      const notFoundRes = await request(app)
        .get("/api/events/00000000-0000-4000-8000-000000000000")
        .set("Authorization", `Bearer ${userToken}`);
      expect(notFoundRes.status).toBe(404);

      const badIdRes = await request(app)
        .get("/api/events/not-a-uuid")
        .set("Authorization", `Bearer ${userToken}`);
      expect(badIdRes.status).toBe(400);
    });
  });

  describe("PUT /api/events/:id, DELETE /api/events/:id, POST /api/events/:id/add-seats", () => {
    it("13. allows ADMIN to update an event and adjusts availableSeats safely when totalSeats changes", async () => {
      const event = await createSampleEvent({
        eventCode: "EVT-UPD-1",
        totalSeats: 100,
        availableSeats: 80, // 20 booked
      });

      const response = await request(app)
        .put(`/api/events/${event.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Updated Event Name",
          ticketPrice: 75.25,
          totalSeats: 120,
        });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        name: "Updated Event Name",
        ticketPrice: 75.25,
        totalSeats: 120,
        availableSeats: 100,
      });

      // Cannot shrink totalSeats below already-booked 20 seats
      const shrinkRes = await request(app)
        .put(`/api/events/${event.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ totalSeats: 15 });
      expect(shrinkRes.status).toBe(409);
    });

    it("14. allows ADMIN to delete an event without bookings and blocks deletion when bookings exist", async () => {
      const emptyEvent = await createSampleEvent({ eventCode: "EVT-DEL-EMPTY" });

      const deleteRes = await request(app)
        .delete(`/api/events/${emptyEvent.id}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.success).toBe(true);

      const prisma = getTestPrisma();
      const eventWithBooking = await createSampleEvent({
        eventCode: "EVT-DEL-BOOKED",
        totalSeats: 50,
        availableSeats: 48,
      });
      await prisma.booking.create({
        data: {
          userId,
          eventId: eventWithBooking.id,
          tickets: 2,
          totalPrice: new Prisma.Decimal("100.00"),
          status: BookingStatus.CONFIRMED,
        },
      });

      const blockedRes = await request(app)
        .delete(`/api/events/${eventWithBooking.id}`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(blockedRes.status).toBe(409);
    });

    it("15. allows ADMIN to add seats atomically without altering existing bookings", async () => {
      const prisma = getTestPrisma();
      const event = await createSampleEvent({
        eventCode: "EVT-SEATS-1",
        totalSeats: 50,
        availableSeats: 45,
      });
      const booking = await prisma.booking.create({
        data: {
          userId,
          eventId: event.id,
          tickets: 5,
          totalPrice: new Prisma.Decimal("250.00"),
          status: BookingStatus.CONFIRMED,
        },
      });

      const response = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ additionalSeats: 30 });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        totalSeats: 80,
        availableSeats: 75,
      });

      const bookingAfter = await prisma.booking.findUnique({
        where: { id: booking.id },
      });
      expect(bookingAfter?.tickets).toBe(5);
      expect(Number(bookingAfter?.totalPrice)).toBe(250);
    });

    it("16. prevents non-admin USER from updating, deleting, or adding seats to events (403)", async () => {
      const event = await createSampleEvent({ eventCode: "EVT-RBAC-1" });

      const putRes = await request(app)
        .put(`/api/events/${event.id}`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ name: "Hijacked" });
      expect(putRes.status).toBe(403);

      const deleteRes = await request(app)
        .delete(`/api/events/${event.id}`)
        .set("Authorization", `Bearer ${userToken}`);
      expect(deleteRes.status).toBe(403);

      const addSeatsRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ additionalSeats: 10 });
      expect(addSeatsRes.status).toBe(403);
    });

    it("17. rejects adding seats with invalid count or onto a past event (400)", async () => {
      const futureEvent = await createSampleEvent({ eventCode: "EVT-ADD-BAD" });
      const badCountRes = await request(app)
        .post(`/api/events/${futureEvent.id}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ additionalSeats: 0 });
      expect(badCountRes.status).toBe(400);

      const pastEvent = await createSampleEvent({
        eventCode: "EVT-ADD-PAST",
        eventDate: new Date(Date.now() - 60_000),
      });
      const pastRes = await request(app)
        .post(`/api/events/${pastEvent.id}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ additionalSeats: 10 });
      expect(pastRes.status).toBe(400);
    });

    it("18. supports PDF { seats: 50 } format, rejects missing/invalid/conflicting add-seats payloads, and preserves 404/403", async () => {
      const event = await createSampleEvent({
        eventCode: "EVT-SEATS-PDF",
        totalSeats: 100,
        availableSeats: 40,
      });

      // PDF format: { "seats": 50 } succeeds and increases availableSeats by exactly 50
      const pdfRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 50 });
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.body.data).toMatchObject({
        totalSeats: 150,
        availableSeats: 90,
      });

      // Both supplied with matching values succeeds
      const matchingRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 10, additionalSeats: 10 });
      expect(matchingRes.status).toBe(200);
      expect(matchingRes.body.data.availableSeats).toBe(100);

      // Missing seat count rejected
      const missingRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({});
      expect(missingRes.status).toBe(400);

      // Invalid values rejected (-5, 1.5, string)
      for (const badPayload of [
        { seats: -5 },
        { seats: 1.5 },
        { seats: "50" },
      ]) {
        const badRes = await request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send(badPayload);
        expect(badRes.status).toBe(400);
      }

      // Conflicting values rejected
      const conflictPayloadRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 50, additionalSeats: 25 });
      expect(conflictPayloadRes.status).toBe(400);

      // Existing 404 for nonexistent event
      const notFoundRes = await request(app)
        .post("/api/events/00000000-0000-4000-8000-000000000000/add-seats")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 50 });
      expect(notFoundRes.status).toBe(404);

      // Existing 403 for non-admin user
      const forbiddenRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ seats: 50 });
      expect(forbiddenRes.status).toBe(403);
    });
  });
});
