import { EventCategory, Prisma, Role } from "@prisma/client";
import bcrypt from "bcrypt";
import { signAuthToken } from "../../src/utils/jwt";
import { getTestPrisma } from "./db";

let sequence = 0;

function nextId(): number {
  sequence += 1;
  return sequence;
}

export async function createAuthenticatedUser(role: Role = Role.USER) {
  const prisma = getTestPrisma();
  const idx = nextId();
  const email = `${role.toLowerCase()}${idx}@test.local`;
  const passwordHash = await bcrypt.hash("TestPass123!", 4);

  const user = await prisma.user.create({
    data: {
      name: `Test ${role} ${idx}`,
      email,
      passwordHash,
      role,
    },
  });

  const token = signAuthToken(user.id, user.role);
  return { user, token };
}

export async function createSampleEvent(
  overrides: Partial<{
    eventCode: string;
    name: string;
    venue: string;
    category: EventCategory;
    description: string;
    eventDate: Date;
    ticketPrice: string | number;
    totalSeats: number;
    availableSeats: number;
  }> = {}
) {
  const prisma = getTestPrisma();
  const idx = nextId();
  const totalSeats = overrides.totalSeats ?? 100;

  return prisma.event.create({
    data: {
      eventCode: overrides.eventCode ?? `EVT-SEED-${idx}`,
      name: overrides.name ?? `Sample Event ${idx}`,
      venue: overrides.venue ?? "Main Arena",
      category: overrides.category ?? EventCategory.CONFERENCE,
      description:
        overrides.description ?? "Sample event description for integration tests.",
      eventDate:
        overrides.eventDate ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      ticketPrice: new Prisma.Decimal(overrides.ticketPrice ?? "50.00"),
      totalSeats,
      availableSeats: overrides.availableSeats ?? totalSeats,
    },
  });
}

