import { z } from "zod";

import { isValidUsername, normalizeUsername } from "@/lib/username";

export { normalizeUsername };

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "fullName")
  .max(120, "fullName")
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), "fullName");

export const emailSchema = z
  .string()
  .trim()
  .min(1, "email")
  .max(320, "email")
  .pipe(z.email("email"))
  .transform((value) => value.toLowerCase());

export const usernameSchema = z
  .string()
  .refine((value) => isValidUsername(value), "username")
  .transform((value) => normalizeUsername(value) ?? "");

export const newPasswordSchema = z
  .string()
  .min(8, "weak")
  .max(128, "weak")
  .regex(/[A-Za-z]/, "weak")
  .regex(/\d/, "weak");

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}
