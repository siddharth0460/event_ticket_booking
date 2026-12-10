import dotenv from "dotenv";
import path from "node:path";

// Force test environment isolation before any application module loads.
process.env.NODE_ENV = "test";

const testEnvPath = path.resolve(process.cwd(), ".env.test");
dotenv.config({ path: testEnvPath, override: true, quiet: true });

const dbUrl = process.env.DATABASE_URL ?? "";
if (dbUrl && !dbUrl.toLowerCase().includes("test")) {
  throw new Error(
    `Unsafe test DATABASE_URL "${dbUrl}". Test suite must target a dedicated test database (e.g., event_booking_test).`
  );
}
