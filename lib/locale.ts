import { routing, type Locale } from "@/i18n/routing";

/** Validates a locale value coming from a form or URL before building a path. */
export function resolveLocale(value: unknown): Locale {
  if (typeof value === "string" && (routing.locales as readonly string[]).includes(value)) {
    return value as Locale;
  }

  return routing.defaultLocale;
}
