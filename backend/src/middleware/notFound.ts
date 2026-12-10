import type { NextFunction, Request, Response } from "express";
import { NotFoundError } from "../utils/AppError";

/**
 * Catch-all middleware for unmatched API routes.
 */
export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}
