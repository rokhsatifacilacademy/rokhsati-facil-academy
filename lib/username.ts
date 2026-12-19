export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;

// Letters, combining marks, numbers, spaces, dots, underscores and hyphens.
// Unicode letters are allowed so French and Arabic names work as usernames.
const USERNAME_ALLOWED_PATTERN = /^[\p{L}\p{M}\p{N}._ -]+$/u;

/** Collapses repeated/outer whitespace so "Akram  Zekri" becomes "Akram Zekri". */
export function cleanUsername(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function isValidUsername(value: string): boolean {
  const candidate = cleanUsername(value);
  return (
    candidate.length >= USERNAME_MIN_LENGTH &&
    candidate.length <= USERNAME_MAX_LENGTH &&
    USERNAME_ALLOWED_PATTERN.test(candidate)
  );
}

export function normalizeUsername(value: string): string | null {
  const candidate = cleanUsername(value).toLowerCase();
  return candidate.length > 0 ? candidate : null;
}
