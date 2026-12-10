import { describe, it, expect } from "vitest";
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

  it("should return 404 JSON error for unmatched routes", async () => {
    const response = await request(app).get("/api/non-existent-route");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "Route GET /api/non-existent-route not found",
      },
    });
  });

  it("should return 400 JSON error for malformed JSON payloads", async () => {
    const response = await request(app)
      .post("/api/health")
      .set("Content-Type", "application/json")
      .send("{ invalid json");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: "BAD_REQUEST",
        message: "Malformed JSON request body",
      },
    });
  });
});
