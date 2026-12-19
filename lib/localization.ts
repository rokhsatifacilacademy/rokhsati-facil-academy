export type ContentLocale = "ar" | "es" | "fr";

export function toContentLocale(locale: string): ContentLocale {
  return locale === "fr" || locale === "ar" ? locale : "es";
}

/** Picks the localized column for a record; Spanish is the safe fallback. */
export function pickLocalized(locale: string, es: string, fr: string, ar: string): string {
  const resolved = toContentLocale(locale);
  if (resolved === "fr") return fr;
  if (resolved === "ar") return ar;
  return es;
}
