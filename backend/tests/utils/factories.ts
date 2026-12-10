import { EventCategory, Prisma, Role } from "@prisma/client";
import bcrypt from "bcrypt";
import { getTestPrisma } from "./db";

let sequence = 0;

function nextId(): number {
  sequence += 1;
  return sequence;
}

export interface CreateUserOverrides {
  name?: string;
  email?: string;
  password?: string;
  role?: Role;
}

export interface CreateEventOverrides {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: EventCategory;
  description?: string;
  eventDate?: Date;
  ticketPrice?: string | number;
  totalSeats?: number;
  availableSeats?: number;
}

export function buildUserInput(overrides: CreateUserOverrides = {}) {
  const idx = nextId();
  return {
    name: overrides.name ?? `Test User ${idx}`,
    email: (overrides.email ?? `user${idx}@test.local`).trim().toLowerCase(),
    password: overrides.password ?? "TestPass123!",
    role: overrides.role ?? Role.USER,
  };
}

export async function createTestUser(overrides: CreateUserOverrides = {}) {
  const prisma = getTestPrisma();
  const data = buildUserInput(overrides);
  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? "4");
  const passwordHash = await bcrypt.hash(data.password, saltRounds);

  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      passwordHash,
      role: data.role,
    },
  });

  return { user, plainPassword: data.password };
}

export async function createTestAdmin(
  overrides: Omit<CreateUserOverrides, "role"> = {}
) {
  return createTestUser({ ...overrides, role: Role.ADMIN });
}

export function buildEventInput(overrides: CreateEventOverrides = {}) {
  const idx = nextId();
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const totalSeats = overrides.totalSeats ?? 50;

  return {
    eventCode: overrides.eventCode ?? `EVT-TEST-${idx}`,
    name: overrides.name ?? `Test Event ${idx}`,
    venue: overrides.venue ?? "Test Convention Hall",
    category: overrides.category ?? EventCategory.CONFERENCE,
    description: overrides.description ?? "Test event description for automated testing.",
    eventDate: overrides.eventDate ?? futureDate,
    ticketPrice: new Prisma.Decimal(overrides.ticketPrice ?? "25.00"),
    totalSeats,
    availableSeats: overrides.availableSeats ?? totalSeats,
  };
}

export async function createTestEvent(overrides: CreateEventOverrides = {}) {
  const prisma = getTestPrisma();
  const data = buildEventInput(overrides);
  return prisma.event.create({ data });
}
