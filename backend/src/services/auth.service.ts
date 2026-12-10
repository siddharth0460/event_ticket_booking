import { Prisma, Role } from "@prisma/client";
import { prisma } from "../config/prisma";
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from "../utils/AppError";
import { signAuthToken } from "../utils/jwt";
import { comparePassword, hashPassword } from "../utils/password";
import type { LoginInput, RegisterInput } from "../validators/auth.validator";

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
}

export interface AuthResult {
  user: SafeUser;
  token: string;
}

const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} as const;

// Pre-formatted dummy bcrypt hash used when email is unknown to keep login timing uniform.
const DUMMY_PASSWORD_HASH =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8N6f0x5G3v4m4R9f9u6k8x0x7W8p6O";

function buildAuthResult(user: SafeUser): AuthResult {
  return {
    user,
    token: signAuthToken(user.id, user.role),
  };
}

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError("Email is already registered");
  }

  const passwordHash = await hashPassword(input.password);

  try {
    // Explicitly force Role.USER so public registration can never escalate privileges.
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: Role.USER,
      },
      select: safeUserSelect,
    });

    return buildAuthResult(user);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ConflictError("Email is already registered");
    }
    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const userRecord = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      ...safeUserSelect,
      passwordHash: true,
    },
  });

  if (!userRecord) {
    await comparePassword(input.password, DUMMY_PASSWORD_HASH);
    throw new UnauthorizedError("Invalid email or password");
  }

  const isValidPassword = await comparePassword(
    input.password,
    userRecord.passwordHash
  );

  if (!isValidPassword) {
    throw new UnauthorizedError("Invalid email or password");
  }

  const { passwordHash: _omitted, ...user } = userRecord;
  return buildAuthResult(user);
}

export async function getCurrentUser(userId: string): Promise<SafeUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: safeUserSelect,
  });

  if (!user) {
    throw new NotFoundError("User not found");
  }

  return user;
}
