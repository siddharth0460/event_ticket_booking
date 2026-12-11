import { afterAll, describe, expect, it, jest } from "@jest/globals";
import request from "supertest";
import app from "../../src/app";
import * as prismaConfig from "../../src/config/prisma";
import { disconnectTestDatabase } from "../utils/db";

describe("Health & Readiness Endpoints", () => {
  afterAll(async () => {
    await disconnectTestDatabase();
  });

  it("GET /api/health returns liveness status", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      message: "Event Booking API is running",
    });
  });

  it("GET /api/health/ready returns 200 when PostgreSQL is reachable", async () => {
    const response = await request(app).get("/api/health/ready");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: "ok",
      database: "connected",
    });
    expect(typeof response.body.uptimeSeconds).toBe("number");
  });

  it("GET /api/health/ready returns 503 when PostgreSQL connectivity fails", async () => {
    const spy = jest
      .spyOn(prismaConfig.prisma, "$queryRaw")
      .mockRejectedValueOnce(new Error("DB unreachable"));

    const response = await request(app).get("/api/health/ready");
    spy.mockRestore();

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      status: "error",
      database: "disconnected",
    });
  });
});

