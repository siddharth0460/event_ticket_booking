import { PrismaClient } from "@prisma/client";

let testPrisma: PrismaClient | undefined;

/**
 * Verifies the active Prisma connection targets a dedicated test database
 * before any destructive cleanup runs.
 */
export function assertTestDatabase(): void {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Refusing to run test DB helpers outside NODE_ENV=test.");
  }

  const dbUrl = process.env.DATABASE_URL ?? "";
  if (!dbUrl.toLowerCase().includes("test")) {
    throw new Error(
      `Refusing to truncate non-test database: "${dbUrl}". Configure .env.test with a dedicated test database.`
    );
  }
}

export function getTestPrisma(): PrismaClient {
  assertTestDatabase();
  if (!testPrisma) {
    testPrisma = new PrismaClient();
  }
  return testPrisma;
}

/**
 * Truncates all domain tables cleanly in dependency order and resets sequences.
 */
export async function resetDatabase(): Promise<void> {
  const prisma = getTestPrisma();
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "bookings", "events", "users" RESTART IDENTITY CASCADE;'
  );
}

export async function disconnectTestDatabase(): Promise<void> {
  if (testPrisma) {
    await testPrisma.$disconnect();
    testPrisma = undefined;
  }
}
