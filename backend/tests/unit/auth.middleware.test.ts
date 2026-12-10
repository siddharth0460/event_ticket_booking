import { describe, expect, it, jest } from "@jest/globals";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { authenticate } from "../../src/middleware/auth.middleware";
import { requireRole } from "../../src/middleware/role.middleware";
import { ForbiddenError, UnauthorizedError } from "../../src/utils/AppError";

function createMockNext() {
  return jest.fn((_err?: unknown) => undefined);
}

describe("Authentication & Role Middleware (unit)", () => {
  const secret = process.env.JWT_SECRET as string;

  it("calls next with UnauthorizedError when Authorization header is missing", () => {
    const req = { headers: {} } as Request;
    const res = {} as Response;
    const next = createMockNext();

    authenticate(req, res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(UnauthorizedError);
  });

  it("calls next with UnauthorizedError for an invalid JWT", () => {
    const req = {
      headers: { authorization: "Bearer invalid.jwt.token" },
    } as Request;
    const res = {} as Response;
    const next = createMockNext();

    authenticate(req, res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it("calls next with UnauthorizedError for an expired JWT", () => {
    const expiredToken = jwt.sign(
      { sub: "user-123", userId: "user-123", role: "USER" },
      secret,
      { expiresIn: -10 }
    );
    const req = {
      headers: { authorization: `Bearer ${expiredToken}` },
    } as Request;
    const res = {} as Response;
    const next = createMockNext();

    authenticate(req, res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it("attaches req.user and calls next() for a valid JWT", () => {
    const token = jwt.sign(
      { sub: "user-123", userId: "user-123", role: "ADMIN" },
      secret,
      { expiresIn: "1h" }
    );
    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as Request;
    const res = {} as Response;
    const next = createMockNext();

    authenticate(req, res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({ id: "user-123", role: "ADMIN" });
  });

  it("blocks non-admin access with ForbiddenError on requireRole('ADMIN')", () => {
    const middleware = requireRole("ADMIN");
    const req = { user: { id: "user-123", role: "USER" } } as Request;
    const res = {} as Response;
    const next = createMockNext();

    middleware(req, res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
  });

  it("allows admin access on requireRole('ADMIN')", () => {
    const middleware = requireRole("ADMIN");
    const req = { user: { id: "admin-1", role: "ADMIN" } } as Request;
    const res = {} as Response;
    const next = createMockNext();

    middleware(req, res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledWith();
  });
});
