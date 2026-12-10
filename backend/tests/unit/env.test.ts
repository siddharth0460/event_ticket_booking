import { describe, it, expect } from "vitest";
import { parseEnv } from "../../src/config/env";

describe("parseEnv", () => {
  it("should apply sensible defaults in test mode", () => {
    const config = parseEnv({ NODE_ENV: "test" });

    expect(config.NODE_ENV).toBe("test");
    expect(config.PORT).toBe(5000);
    expect(config.CORS_ORIGIN).toBe("http://localhost:5173");
    expect(config.JWT_EXPIRES_IN).toBe("24h");
  });

  it("should require DATABASE_URL and strong JWT_SECRET outside test mode", () => {
    expect(() => parseEnv({ NODE_ENV: "development" })).toThrow(
      /DATABASE_URL is required/
    );

    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://localhost:5432/db",
        JWT_SECRET: "short",
      })
    ).toThrow(/JWT_SECRET must be at least 32 characters/);
  });

  it("should succeed in production when required env vars are valid", () => {
    const config = parseEnv({
      NODE_ENV: "production",
      PORT: "8080",
      CORS_ORIGIN: "https://tickets.example.com",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
      JWT_SECRET: "a-very-strong-random-secret-key-32-chars",
      JWT_EXPIRES_IN: "12h",
    });

    expect(config.PORT).toBe(8080);
    expect(config.CORS_ORIGIN).toBe("https://tickets.example.com");
    expect(config.JWT_EXPIRES_IN).toBe("12h");
  });
});
