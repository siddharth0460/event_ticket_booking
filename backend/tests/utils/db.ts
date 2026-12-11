import { PrismaClient } from "@prisma/client";
import { prisma as appPrisma } from "../../src/config/prisma";
import { resetRateLimitStores } from "../../src/middleware/rateLimit.middleware";

export function assertTestDatabase(): void {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Refusing to run test DB helpers outside NODE_ENV=test.");
  }

  const dbUrl = process.env.DATABASE_URL ?? "";
  if (!dbUrl.toLowerCase().includes("test")) {
    throw new Error(`Refusing to truncate non-test database: "${dbUrl}".`);
  }
}

export function getTestPrisma(): PrismaClient {
  assertTestDatabase();
  return appPrisma;
}

export async function resetDatabase(): Promise<void> {
  resetRateLimitStores();
  const prisma = getTestPrisma();
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "bookings", "events", "users" RESTART IDENTITY CASCADE;'
  );
}

export async function disconnectTestDatabase(): Promise<void> {
  await appPrisma.$disconnect();
}

