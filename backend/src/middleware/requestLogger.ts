import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";

/**
 * Lightweight HTTP request logger for development/non-test environments.
 */
export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (env.NODE_ENV === "test") {
    next();
    return;
  }

  const startTime = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs =
      Number(process.hrtime.bigint() - startTime) / 1_000_000;
    const timestamp = new Date().toISOString();
    console.log(
      `[${timestamp}] ${req.method} ${req.originalUrl} ${res.statusCode} - ${durationMs.toFixed(1)}ms`
    );
  });

  next();
}
