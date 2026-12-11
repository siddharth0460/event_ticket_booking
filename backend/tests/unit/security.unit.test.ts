import { describe, expect, it } from "@jest/globals";
import { parseEnv } from "../../src/config/env";

describe("Security Environment Configuration (unit)", () => {
  it("rejects wildcard '*' in CORS_ORIGIN", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://user:pass@localhost:5432/event_booking_test",
        JWT_SECRET: "a".repeat(32),
        CORS_ORIGIN: "*",
      })
    ).toThrow(/CORS_ORIGIN/i);
  });

  it("rejects weak JWT_SECRET shorter than 32 characters", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://user:pass@localhost:5432/event_booking_test",
        JWT_SECRET: "too-short",
        CORS_ORIGIN: "http://localhost:5173",
      })
    ).toThrow(/JWT_SECRET/i);
  });
});
