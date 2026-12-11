import { z } from "zod";

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z
      .string()
      .trim()
      .email()
      .max(255)
      .transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(8)
      .max(72, "Password cannot exceed 72 characters")
      .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
        message: "Password cannot exceed 72 UTF-8 bytes",
      })
      .regex(/[A-Za-z]/)
      .regex(/\d/),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(1)
      .max(128, "Password exceeds maximum length"),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

