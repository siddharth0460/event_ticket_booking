import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

const nodeEnv = process.env.NODE_ENV ?? "development";

/**
 * Singleton PrismaClient instance to prevent exhausting PostgreSQL connections
 * across hot reloads in development.
 */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: nodeEnv === "development" ? ["warn", "error"] : ["error"],
  });

if (nodeEnv !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Verifies live PostgreSQL connectivity using a lightweight query.
 */
export async function verifyDatabaseConnection(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
}
