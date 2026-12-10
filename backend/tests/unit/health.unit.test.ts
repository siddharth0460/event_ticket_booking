import { describe, expect, it } from "@jest/globals";
import app from "../../src/app";

describe("Express app setup (unit)", () => {
  it("should export a configured Express application instance", () => {
    expect(app).toBeDefined();
    expect(typeof app).toBe("function");
  });

  it("should enforce NODE_ENV=test and isolated test database URL", () => {
    expect(process.env.NODE_ENV).toBe("test");
    expect(process.env.DATABASE_URL?.toLowerCase()).toContain("test");
  });
});
