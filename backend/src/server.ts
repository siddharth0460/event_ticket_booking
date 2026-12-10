import type { Server } from "node:http";
import app from "./app";
import { env } from "./config/env";
import { prisma, verifyDatabaseConnection } from "./config/prisma";

let server: Server | undefined;

async function startServer(): Promise<void> {
  await verifyDatabaseConnection();

  server = app.listen(env.PORT, () => {
    console.log(
      `Event Booking API running in ${env.NODE_ENV} mode on port ${env.PORT}`
    );
  });
}

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}. Shutting down gracefully...`);

  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

startServer().catch(async (error: unknown) => {
  console.error("Failed to start server:", error);
  await prisma.$disconnect();
  process.exit(1);
});
