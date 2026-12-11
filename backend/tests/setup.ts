import dotenv from "dotenv";
import path from "node:path";

process.env.NODE_ENV = "test";

const testEnvPath = path.resolve(process.cwd(), ".env.test");
dotenv.config({ path: testEnvPath, override: true, quiet: true });

const dbUrl = process.env.DATABASE_URL ?? "";
if (!dbUrl.toLowerCase().includes("test")) {
  throw new Error(
    `Unsafe test DATABASE_URL "${dbUrl}". Configure .env.test with a dedicated test database.`
  );
}

