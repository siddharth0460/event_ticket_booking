import "dotenv/config";
import { EventCategory, Prisma, Role } from "@prisma/client";
import bcrypt from "bcrypt";
import { prisma } from "../src/config/prisma";

interface AdminSeedConfig {
  name: string;
  email: string;
  password: string;
  saltRounds: number;
}

function getAdminSeedConfig(): AdminSeedConfig {
  const name = process.env.ADMIN_NAME?.trim() || "System Admin";
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const rawSaltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? "10");

  if (!email) {
    throw new Error(
      "ADMIN_EMAIL environment variable is required to run database seeding."
    );
  }

  if (!password || password.length < 8) {
    throw new Error(
      "ADMIN_PASSWORD environment variable is required (minimum 8 characters) to run database seeding."
    );
  }

  const saltRounds =
    Number.isInteger(rawSaltRounds) && rawSaltRounds >= 10 && rawSaltRounds <= 14
      ? rawSaltRounds
      : 10;

  return { name, email, password, saltRounds };
}

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(18, 0, 0, 0);
  return date;
}

async function seedAdmin(): Promise<void> {
  const { name, email, password, saltRounds } = getAdminSeedConfig();
  const passwordHash = await bcrypt.hash(password, saltRounds);

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      name,
      passwordHash,
      role: Role.ADMIN,
    },
    create: {
      name,
      email,
      passwordHash,
      role: Role.ADMIN,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  });

  console.log(`Seeded ADMIN user: ${admin.email} (${admin.id})`);
}

async function seedSampleEvents(): Promise<void> {
  const sampleEvents = [
    {
      eventCode: "EVT-DEVCONF-2027",
      name: "DevConf India 2027",
      venue: "Bengaluru International Convention Centre",
      category: EventCategory.CONFERENCE,
      description:
        "Annual software architecture, distributed systems, and PostgreSQL engineering summit.",
      eventDate: daysFromNow(30),
      ticketPrice: new Prisma.Decimal("79.99"),
      totalSeats: 250,
      availableSeats: 250,
    },
    {
      eventCode: "EVT-JAZZ-NIGHT-2027",
      name: "Midnight Jazz Live",
      venue: "Blue Note Arena, Mumbai",
      category: EventCategory.CONCERT,
      description:
        "An intimate evening of contemporary jazz performances with guest ensembles.",
      eventDate: daysFromNow(14),
      ticketPrice: new Prisma.Decimal("45.00"),
      totalSeats: 120,
      availableSeats: 120,
    },
    {
      eventCode: "EVT-TS-WORKSHOP-2027",
      name: "Production TypeScript & TDD Workshop",
      venue: "Incubyte Tech Hub, Pune",
      category: EventCategory.WORKSHOP,
      description:
        "Hands-on full-day workshop on test-driven backend engineering with TypeScript and Prisma.",
      eventDate: daysFromNow(21),
      ticketPrice: new Prisma.Decimal("0.00"),
      totalSeats: 60,
      availableSeats: 60,
    },
  ];

  for (const event of sampleEvents) {
    await prisma.event.upsert({
      where: { eventCode: event.eventCode },
      update: {
        name: event.name,
        venue: event.venue,
        category: event.category,
        description: event.description,
        eventDate: event.eventDate,
        ticketPrice: event.ticketPrice,
      },
      create: event,
    });
  }

  console.log(`Seeded ${sampleEvents.length} sample upcoming events.`);
}

async function main(): Promise<void> {
  await seedAdmin();
  if (process.env.NODE_ENV !== "production") {
    await seedSampleEvents();
  }
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
