import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";

const envFile = process.env.NODE_ENV === "test" ? ".env.test" : ".env";
dotenv.config({
  path: path.resolve(process.cwd(), envFile),
  quiet: true,
});

const KNOWN_PLACEHOLDER_SECRETS = new Set([
  "replace-with-a-unique-random-secret-at-least-32-chars",
  "replace_with_a_long_random_secret",
  "test-only-jwt-secret-key-at-least-32-characters-long",
]);

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5001),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    CORS_ORIGIN: z
      .string()
      .trim()
      .min(1)
      .default("http://localhost:5173")
      .refine(
        (value) =>
          value
            .split(",")
            .map((origin) => origin.trim())
            .filter(Boolean)
            .every((origin) => origin !== "*"),
        {
          message:
            "CORS_ORIGIN cannot contain wildcard '*' when credentials are enabled",
        }
      ),
    DATABASE_URL: z.string().trim().min(1, "DATABASE_URL is required"),
    JWT_SECRET: z
      .string()
      .min(32, "JWT_SECRET must be at least 32 characters long"),
    JWT_EXPIRES_IN: z.string().trim().min(1).default("24h"),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(14).default(10),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === "production" &&
      KNOWN_PLACEHOLDER_SECRETS.has(data.JWT_SECRET)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["JWT_SECRET"],
        message: "Production JWT_SECRET must not use an example or test placeholder",
      });
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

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

