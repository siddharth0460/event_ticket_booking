import type { NextFunction, Request, Response } from "express";
import { TooManyRequestsError } from "../utils/AppError";

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  message?: string;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const stores = new Set<Map<string, RateLimitBucket>>();

/**
 * Resets all in-memory rate-limit buckets. Intended for deterministic testing.
 */
export function resetRateLimitStores(): void {
  for (const store of stores) {
    store.clear();
  }
}

function getClientKey(req: Request): string {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

/**
 * Lightweight zero-dependency IP-scoped fixed-window rate limiter middleware.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const {
    windowMs,
    maxRequests,
    message = "Too many requests. Please try again later.",
  } = options;

  const buckets = new Map<string, RateLimitBucket>();
  stores.add(buckets);

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = getClientKey(req);

    // Prune expired buckets opportunistically when map grows.
    if (buckets.size > 1000) {
      for (const [entryKey, bucket] of buckets) {
        if (bucket.resetAt <= now) {
          buckets.delete(entryKey);
        }
      }
    }

    const existing = buckets.get(key);
    const activeBucket: RateLimitBucket =
      existing && existing.resetAt > now
        ? existing
        : { count: 0, resetAt: now + windowMs };

    activeBucket.count += 1;
    buckets.set(key, activeBucket);

    const remaining = Math.max(0, maxRequests - activeBucket.count);
    const resetSeconds = Math.ceil((activeBucket.resetAt - now) / 1000);

    res.setHeader("RateLimit-Limit", String(maxRequests));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(Math.max(0, resetSeconds)));

    if (activeBucket.count > maxRequests) {
      res.setHeader("Retry-After", String(Math.max(1, resetSeconds)));
      next(new TooManyRequestsError(message));
      return;
    }

    next();
  };
}
