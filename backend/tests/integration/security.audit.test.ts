import { afterAll, beforeEach, describe, expect, it } from "@jest/globals";
import { Role } from "@prisma/client";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app";
import { signAuthToken } from "../../src/utils/jwt";
import {
  disconnectTestDatabase,
  getTestPrisma,
  resetDatabase,
} from "../utils/db";
import { createAuthenticatedUser, createSampleEvent } from "../utils/factories";

describe("Security Audit Regression Suite (integration)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it("enforces rate limiting on POST /api/auth/login with 429 and Retry-After headers", async () => {
    for (let i = 0; i < 20; i += 1) {
      const res = await request(app).post("/api/auth/login").send({
        email: "nobody@example.com",
        password: "WrongPassword123",
      });
      expect(res.status).toBe(401);
    }

    const blocked = await request(app).post("/api/auth/login").send({
      email: "nobody@example.com",
      password: "WrongPassword123",
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("TOO_MANY_REQUESTS");
    expect(blocked.headers["retry-after"]).toBeDefined();
    expect(blocked.headers["ratelimit-remaining"]).toBe("0");
  });

  it("enforces rate limiting on POST /api/auth/register with 429", async () => {
    for (let i = 0; i < 10; i += 1) {
      const res = await request(app).post("/api/auth/register").send({
        name: "Rate User",
        email: `rateuser${i}@example.com`,
        password: "StrongPassword123",
      });
      expect(res.status).toBe(201);
    }

    const blocked = await request(app).post("/api/auth/register").send({
      name: "Rate User Blocked",
      email: "rateblocked@example.com",
      password: "StrongPassword123",
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("TOO_MANY_REQUESTS");
  });

  it("rejects JWT tokens signed with non-HS256 algorithms or alg=none", async () => {
    const { user } = await createAuthenticatedUser(Role.USER);
    const secret = process.env.JWT_SECRET as string;

    const hs384Token = jwt.sign(
      { sub: user.id, userId: user.id, role: "ADMIN" },
      secret,
      { algorithm: "HS384", expiresIn: "1h" }
    );

    const unsignedHeader = Buffer.from(
      JSON.stringify({ alg: "none", typ: "JWT" })
    ).toString("base64url");
    const unsignedPayload = Buffer.from(
      JSON.stringify({ sub: user.id, userId: user.id, role: "ADMIN" })
    ).toString("base64url");
    const noneToken = `${unsignedHeader}.${unsignedPayload}.`;

    const res384 = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${hs384Token}`);
    expect(res384.status).toBe(401);

    const resNone = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${noneToken}`);
    expect(resNone.status).toBe(401);
  });

  it("allows configured CORS origins and omits CORS headers for untrusted origins", async () => {
    const trusted = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:5173");
    expect(trusted.status).toBe(200);
    expect(trusted.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173"
    );

    const untrusted = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");
    expect(untrusted.status).toBe(200);
    expect(untrusted.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rejects passwords exceeding bcrypt 72-byte limit on register and oversized passwords on login", async () => {
    const longPassword = `${"A1".repeat(36)}x`; // 73 bytes

    const registerRes = await request(app).post("/api/auth/register").send({
      name: "Long Password User",
      email: "longpw@example.com",
      password: longPassword,
    });
    expect(registerRes.status).toBe(400);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({
        email: "longpw@example.com",
        password: "A".repeat(200),
      });
    expect(loginRes.status).toBe(400);
  });

  it("prevents decimal money overflow, excessive seat expansion, and stale deleted-user bookings cleanly", async () => {
    const { user, token: userToken } = await createAuthenticatedUser(Role.USER);
    const { token: adminToken } = await createAuthenticatedUser(Role.ADMIN);

    // Rejects ticket prices above validator bound cleanly with 400
    const badPriceRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        eventCode: "EVT-MAX-PRICE",
        name: "Overpriced Event",
        venue: "Main Hall",
        category: "CONCERT",
        description: "Test price ceiling validation",
        eventDate: new Date(Date.now() + 86_400_000).toISOString(),
        ticketPrice: 1_000_000,
        totalSeats: 10,
      });
    expect(badPriceRes.status).toBe(400);

    // Create high-price event where multi-ticket purchase would exceed DECIMAL(10, 2)
    const highPriceEvent = await createSampleEvent({
      eventCode: "EVT-OVERFLOW-GUARD",
      ticketPrice: 50_000,
      totalSeats: 5_000,
      availableSeats: 5_000,
    });

    const overflowBooking = await request(app)
      .post(`/api/events/${highPriceEvent.id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 2_500 }); // 125,000,000.00 > 99,999,999.99

    expect(overflowBooking.status).toBe(400);

    const prisma = getTestPrisma();
    const afterFailedBook = await prisma.event.findUnique({
      where: { id: highPriceEvent.id },
    });
    expect(afterFailedBook?.availableSeats).toBe(5_000);

    // Rejects add-seats exceeding 100,000 capacity cap
    const nearCapEvent = await createSampleEvent({
      eventCode: "EVT-CAP-GUARD",
      totalSeats: 99_995,
      availableSeats: 99_995,
    });
    const capRes = await request(app)
      .post(`/api/events/${nearCapEvent.id}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ additionalSeats: 10 });
    expect(capRes.status).toBe(400);

    // Valid JWT for deleted user fails booking cleanly with 401 (not 409/500)
    await prisma.user.delete({ where: { id: user.id } });
    const orphanToken = signAuthToken(user.id, Role.USER);
    const orphanRes = await request(app)
      .post(`/api/events/${highPriceEvent.id}/book`)
      .set("Authorization", `Bearer ${orphanToken}`)
      .send({ tickets: 1 });
    expect(orphanRes.status).toBe(401);
  });
});
