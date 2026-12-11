import type { Role } from "@prisma/client";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

export interface AuthTokenPayload {
  sub: string;
  userId: string;
  role: Role;
}

export function signAuthToken(userId: string, role: Role): string {
  const payload: AuthTokenPayload = {
    sub: userId,
    userId,
    role,
  };

  return jwt.sign(payload, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ["HS256"],
  });

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof decoded.sub !== "string" ||
    (decoded.role !== "USER" && decoded.role !== "ADMIN")
  ) {
    throw new jwt.JsonWebTokenError("Invalid token payload");
  }

  return {
    sub: decoded.sub,
    userId: typeof decoded.userId === "string" ? decoded.userId : decoded.sub,
    role: decoded.role,
  };
}

