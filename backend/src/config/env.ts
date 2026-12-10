import "dotenv/config";
import { z } from "zod";

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CORS_ORIGIN: z.string().trim().min(1).default("http://localhost:5173"),
  DATABASE_URL: z.string().trim().optional(),
  JWT_SECRET: z.string().optional(),
  JWT_EXPIRES_IN: z.string().trim().min(1).default("24h"),
});

export const envSchema = baseEnvSchema.superRefine((data, ctx) => {
  // Enforce required database and auth secrets in non-test environments without hardcoding fallbacks.
  if (data.NODE_ENV !== "test") {
    if (!data.DATABASE_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "DATABASE_URL is required",
      });
    }
    if (!data.JWT_SECRET || data.JWT_SECRET.length < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["JWT_SECRET"],
        message: "JWT_SECRET must be at least 32 characters long",
      });
    }
  }
});

export type EnvConfig = z.infer<typeof envSchema>;

/**
 * Parses and validates environment variables against the Zod schema.
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  return result.data;
}

export const env: EnvConfig = parseEnv();
