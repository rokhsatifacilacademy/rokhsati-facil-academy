import { randomInt } from "node:crypto";

const TEMP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/**
 * Generates a readable one-time password (12 chars, ~71 bits of entropy)
 * shown to the administrator exactly once after creation or reset.
 */
export function generateTemporaryPassword(): string {
  const chars: string[] = [];

  for (let index = 0; index < 12; index += 1) {
    chars.push(TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]);
  }

  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`;
}

export type PasswordPolicyError = "required" | "weak" | "mismatch" | "same";

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

export function validateNewPassword(
  password: string,
  confirmation: string,
  currentPassword?: string,
): PasswordPolicyError | null {
  if (!password || !confirmation) {
    return "required";
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return "weak";
  }

  if (password.length < PASSWORD_MIN_LENGTH || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "weak";
  }

  if (password !== confirmation) {
    return "mismatch";
  }

  if (currentPassword !== undefined && password === currentPassword) {
    return "same";
  }

  return null;
}
