import { describe, it, expect, jest } from "@jest/globals";
import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { errorHandler } from "../../src/middleware/errorHandler";
import { NotFoundError } from "../../src/utils/AppError";

function createMockResponse() {
  const json = jest.fn((_body?: unknown) => undefined);
  const status = jest.fn((_code: number) => ({ json }));
  return {
    res: { status } as unknown as Response,
    status,
    json,
  };
}

const mockReq = {} as Request;
const mockNext = jest.fn() as unknown as NextFunction;

describe("errorHandler middleware", () => {
  it("should serialize AppError instances cleanly", () => {
    const { res, status, json } = createMockResponse();
    errorHandler(new NotFoundError("Event missing"), mockReq, res, mockNext);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "Event missing",
      },
    });
  });

  it("should map ZodError to 400 VALIDATION_ERROR with field details", () => {
    const { res, status, json } = createMockResponse();
    const parsed = z.object({ tickets: z.number().int().positive() }).safeParse({
      tickets: 0,
    });

    if (parsed.success) {
      throw new Error("Expected Zod validation failure");
    }

    errorHandler(parsed.error, mockReq, res, mockNext);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [
          {
            field: "tickets",
            message: expect.any(String),
          },
        ],
      },
    });
  });

  it("should map Prisma P2002 unique constraint errors to 409 CONFLICT", () => {
    const { res, status, json } = createMockResponse();
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed",
      {
        code: "P2002",
        clientVersion: "6.19.3",
      }
    );

    errorHandler(prismaError, mockReq, res, mockNext);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: "CONFLICT",
        message: "A record with this unique value already exists",
      },
    });
  });

  it("should return generic 500 error for unexpected exceptions", () => {
    const { res, status, json } = createMockResponse();
    errorHandler(new Error("Unexpected crash"), mockReq, res, mockNext);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Internal server error",
      },
    });
  });
});
