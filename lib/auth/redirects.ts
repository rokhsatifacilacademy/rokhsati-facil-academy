import type { Locale } from "@/i18n/routing";
import type { UserRole } from "@/lib/auth/session";

const MAX_NEXT_LENGTH = 512;

/**
 * Accepts only same-site, locale-prefixed paths. This prevents open redirects
 * while preserving the destination a visitor originally requested.
 */
export function safeNextPath(value: unknown, locale: Locale): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const candidate = value.trim();

  if (
    !candidate ||
    candidate.length > MAX_NEXT_LENGTH ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return null;
  }

  const pathname = candidate.split(/[?#]/, 1)[0];

  if (pathname !== `/${locale}` && !pathname.startsWith(`/${locale}/`)) {
    return null;
  }

  const loginPath = `/${locale}/login`;

  // Never return to the login page itself after authenticating.
  if (pathname === loginPath || pathname.startsWith(`${loginPath}/`)) {
    return null;
  }

  return candidate;
}

export function buildLoginPath(locale: Locale, nextPath?: string | null) {
  const safeNext = safeNextPath(nextPath, locale);
  return safeNext ? `/${locale}/login?next=${encodeURIComponent(safeNext)}` : `/${locale}/login`;
}

export function getDefaultDashboardPath(locale: Locale, role: UserRole) {
  return role === "ADMIN" ? `/${locale}/admin` : `/${locale}/dashboard`;
}
