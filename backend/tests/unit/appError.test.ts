import { describe, it, expect } from "@jest/globals";
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../../src/utils/AppError";

describe("AppError hierarchy", () => {
  it("should create operational errors with expected status codes and codes", () => {
    const badRequest = new BadRequestError("Invalid input");
    const validation = new ValidationError("Validation failed", [
      { field: "email", message: "Invalid email" },
    ]);
    const unauthorized = new UnauthorizedError();
    const forbidden = new ForbiddenError();
    const notFound = new NotFoundError("Event not found");
    const conflict = new ConflictError("Insufficient seats");

    expect(badRequest).toBeInstanceOf(AppError);
    expect(badRequest.statusCode).toBe(400);
    expect(badRequest.code).toBe("BAD_REQUEST");
    expect(badRequest.isOperational).toBe(true);

    expect(validation.statusCode).toBe(400);
    expect(validation.code).toBe("VALIDATION_ERROR");
    expect(validation.details).toEqual([
      { field: "email", message: "Invalid email" },
    ]);

    expect(unauthorized.statusCode).toBe(401);
    expect(forbidden.statusCode).toBe(403);
    expect(notFound.statusCode).toBe(404);
    expect(conflict.statusCode).toBe(409);
  });
});
