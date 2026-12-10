import { describe, expect, it } from "@jest/globals";
import request from "supertest";
import app from "../../src/app";

describe("GET /api/health", () => {
  it("should return API health status", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      message: "Event Booking API is running",
    });
  });

  it("should return JSON content-type header", async () => {
    const response = await request(app).get("/api/health");

    expect(response.headers["content-type"]).toMatch(/application\/json/);
  });
});
