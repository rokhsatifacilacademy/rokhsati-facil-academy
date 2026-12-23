import "server-only";

import { io } from "next/cache";

import { getActiveAdmin } from "@/lib/auth/guards";
import { normalizeWhatsAppNumber } from "@/lib/config";
import { AUDIT_ACTIONS, writeAuditLog } from "@/lib/data/audit";
import { createAdminNotification } from "@/lib/data/notifications";
import { getServiceClient, throwIfError } from "@/lib/supabase/data";
import type { Locale } from "@/i18n/routing";

export type SupportedLanguage = "ar" | "es" | "fr";

export type AcademySettings = {
  academyName: string;
  logoUrl: string;
  contactEmail: string;
  contactPhone: string;
  whatsappNumber: string;
  defaultLanguage: SupportedLanguage;
  availableLanguages: SupportedLanguage[];
  maintenanceMode: boolean;
  coursesVisibility: "published" | "hidden";
};

export type AcademySettingsInput = {
  academyName: string;
  logoUrl: string;
  contactEmail: string;
  contactPhone: string;
  whatsappNumber: string;
  defaultLanguage: string;
  availableLanguages: string[];
  maintenanceMode: boolean;
  coursesVisibility: string;
};

const SETTING_KEYS = {
  academyName: "academy_name",
  logoUrl: "logo_url",
  contactEmail: "contact_email",
  contactPhone: "contact_phone",
  whatsappNumber: "whatsapp_number",
  defaultLanguage: "default_language",
  availableLanguages: "available_languages",
  maintenanceMode: "maintenance_mode",
  coursesVisibility: "courses_visibility",
  siteContent: "site_content",
} as const;

export const DEFAULT_ACADEMY_SETTINGS: AcademySettings = {
  academyName: "Rokhsati Fácil Academy",
  logoUrl: "",
  contactEmail: "",
  contactPhone: "",
  whatsappNumber: "",
  defaultLanguage: "ar",
  availableLanguages: ["ar", "es", "fr"],
  maintenanceMode: false,
  coursesVisibility: "published",
};

const LANGUAGES: SupportedLanguage[] = ["ar", "es", "fr"];

async function readSettingRows(): Promise<Map<string, string>> {
  try {
    const { data, error } = await getServiceClient()
      .from("academy_settings")
      .select("key, value");
    if (error) return new Map();
    const rows = (data ?? []) as Array<{ key: string; value: string }>;
    return new Map(rows.map((row) => [row.key, row.value]));
  } catch {
    return new Map();
  }
}

function parseLanguages(raw: string | undefined, fallback: SupportedLanguage[]) {
  if (!raw) return fallback;
  const values = raw
    .split(",")
    .map((value) => value.trim())
    .filter((value): value is SupportedLanguage => LANGUAGES.includes(value as SupportedLanguage));
  return values.length > 0 ? Array.from(new Set(values)) : fallback;
}

/** Async settings read backed by Supabase `academy_settings`. */
export async function readAcademySettings(): Promise<AcademySettings> {
  const rows = await readSettingRows();
  const defaultLanguage = rows.get(SETTING_KEYS.defaultLanguage);
  const languages = parseLanguages(
    rows.get(SETTING_KEYS.availableLanguages),
    DEFAULT_ACADEMY_SETTINGS.availableLanguages,
  );
  const validDefault = LANGUAGES.includes(defaultLanguage as SupportedLanguage)
    ? (defaultLanguage as SupportedLanguage)
    : DEFAULT_ACADEMY_SETTINGS.defaultLanguage;

  return {
    academyName: rows.get(SETTING_KEYS.academyName)?.trim() || DEFAULT_ACADEMY_SETTINGS.academyName,
    logoUrl: rows.get(SETTING_KEYS.logoUrl)?.trim() || "",
    contactEmail: rows.get(SETTING_KEYS.contactEmail)?.trim() || "",
    contactPhone: rows.get(SETTING_KEYS.contactPhone)?.trim() || "",
    whatsappNumber: rows.get(SETTING_KEYS.whatsappNumber)?.trim() || "",
    defaultLanguage: validDefault,
    availableLanguages: languages.includes(validDefault) ? languages : [validDefault, ...languages.filter((l) => l !== validDefault)],
    maintenanceMode: rows.get(SETTING_KEYS.maintenanceMode) === "1",
    coursesVisibility: rows.get(SETTING_KEYS.coursesVisibility) === "hidden" ? "hidden" : "published",
  };
}

/** Request-time settings read; `io()` keeps prerendering from baking DB state. */
export async function getAcademySettings(): Promise<AcademySettings> {
  await io();
  return readAcademySettings();
}

/* -------------------------------------------------------------------------- */
/* Website content                                                            */
/* -------------------------------------------------------------------------- */

export type LocalizedText = { ar: string; es: string; fr: string };

export type SiteFaqItem = { id: string; question: LocalizedText; answer: LocalizedText };
export type SiteTestimonial = {
  id: string;
  name: string;
  role: LocalizedText;
  quote: LocalizedText;
};

export type SiteContent = {
  hero: {
    badge: LocalizedText;
    title: LocalizedText;
    subtitle: LocalizedText;
  };
  intro: { title: LocalizedText; body: LocalizedText };
  about: { title: LocalizedText; body: LocalizedText };
  contact: { title: LocalizedText; body: LocalizedText };
  footer: { note: LocalizedText };
  seo: { title: LocalizedText; description: LocalizedText };
  faq: SiteFaqItem[];
  testimonials: SiteTestimonial[];
  updatedAt: string | null;
};

export function emptyLocalized(): LocalizedText {
  return { ar: "", es: "", fr: "" };
}

export const EMPTY_SITE_CONTENT: SiteContent = {
  hero: { badge: emptyLocalized(), title: emptyLocalized(), subtitle: emptyLocalized() },
  intro: { title: emptyLocalized(), body: emptyLocalized() },
  about: { title: emptyLocalized(), body: emptyLocalized() },
  contact: { title: emptyLocalized(), body: emptyLocalized() },
  footer: { note: emptyLocalized() },
  seo: { title: emptyLocalized(), description: emptyLocalized() },
  faq: [],
  testimonials: [],
  updatedAt: null,
};

function text(value: unknown, max: number): string {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").slice(0, max)
    : "";
}

function localized(value: unknown, max = 800): LocalizedText {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    ar: text(record.ar, max),
    es: text(record.es, max),
    fr: text(record.fr, max),
  };
}

export function normalizeSiteContent(value: unknown): SiteContent {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const section = (key: string) =>
    record[key] && typeof record[key] === "object"
      ? (record[key] as Record<string, unknown>)
      : {};
  const hero = section("hero");
  const intro = section("intro");
  const about = section("about");
  const contact = section("contact");
  const footer = section("footer");
  const seo = section("seo");
  const rawFaq = Array.isArray(record.faq) ? record.faq : [];
  const rawTestimonials = Array.isArray(record.testimonials) ? record.testimonials : [];

  const faq: SiteFaqItem[] = rawFaq.slice(0, 40).map((item, index) => {
    const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      id: text(row.id, 60) || `faq-${index + 1}`,
      question: localized(row.question, 300),
      answer: localized(row.answer, 2000),
    };
  });

  const testimonials: SiteTestimonial[] = rawTestimonials.slice(0, 30).map((item, index) => {
    const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      id: text(row.id, 60) || `testimonial-${index + 1}`,
      name: text(row.name, 120),
      role: localized(row.role, 160),
      quote: localized(row.quote, 1200),
    };
  });

  return {
    hero: {
      badge: localized(hero.badge, 160),
      title: localized(hero.title, 240),
      subtitle: localized(hero.subtitle, 1200),
    },
    intro: { title: localized(intro.title, 200), body: localized(intro.body, 3000) },
    about: { title: localized(about.title, 200), body: localized(about.body, 4000) },
    contact: { title: localized(contact.title, 200), body: localized(contact.body, 2000) },
    footer: { note: localized(footer.note, 600) },
    seo: { title: localized(seo.title, 200), description: localized(seo.description, 500) },
    faq,
    testimonials,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : null,
  };
}

export async function readSiteContent(): Promise<SiteContent> {
  let raw: unknown;
  try {
    const { data, error } = await getServiceClient()
      .from("site_content")
      .select("value")
      .eq("key", "site_content")
      .maybeSingle();
    if (error) return EMPTY_SITE_CONTENT;
    raw = (data as { value?: unknown } | null)?.value;
  } catch {
    raw = undefined;
  }
  if (raw === null || raw === undefined) return EMPTY_SITE_CONTENT;
  if (typeof raw === "string") {
    try {
      return normalizeSiteContent(JSON.parse(raw));
    } catch {
      return EMPTY_SITE_CONTENT;
    }
  }
  return normalizeSiteContent(raw);
}

export async function getSiteContent(): Promise<SiteContent> {
  await io();
  return readSiteContent();
}

export function pickLocalized(value: LocalizedText | undefined, locale: string): string {
  if (!value) return "";
  const selected = (value as Record<string, string>)[locale];
  if (selected && selected.trim()) return selected.trim();
  return value.ar.trim() || value.es.trim() || value.fr.trim() || "";
}

export function hasAnyLocalized(value: LocalizedText | undefined): boolean {
  return Boolean(value && (value.ar.trim() || value.es.trim() || value.fr.trim()));
}

/* -------------------------------------------------------------------------- */
/* Admin mutations                                                            */
/* -------------------------------------------------------------------------- */

export type SiteMutationResult =
  | { ok: true }
  | { ok: false, error: "unauthorized" | "validation" | "unexpected" };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function updateAcademySettings(
  input: AcademySettingsInput,
): Promise<SiteMutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const academyName = text(input?.academyName, 160).trim();
  const logoUrl = text(input?.logoUrl, 500).trim();
  const contactEmail = text(input?.contactEmail, 320).trim();
  const contactPhone = text(input?.contactPhone, 40).trim();
  const defaultLanguage = LANGUAGES.includes(input?.defaultLanguage as SupportedLanguage)
    ? (input.defaultLanguage as SupportedLanguage)
    : null;
  const availableLanguages = Array.isArray(input?.availableLanguages)
    ? Array.from(
        new Set(
          input.availableLanguages.filter((value): value is SupportedLanguage =>
            LANGUAGES.includes(value as SupportedLanguage),
          ),
        ),
      )
    : [];
  const rawWhatsapp = text(input?.whatsappNumber, 40).trim();
  const whatsappNumber = rawWhatsapp ? normalizeWhatsAppNumber(rawWhatsapp) : "";
  const coursesVisibility =
    input?.coursesVisibility === "hidden"
      ? "hidden"
      : input?.coursesVisibility === "published"
        ? "published"
        : null;

  if (
    academyName.length < 2 ||
    (logoUrl &&
      !(
        logoUrl.startsWith("/") && !logoUrl.startsWith("//") && !logoUrl.includes("..")
      ) &&
      !/^https:\/\/[^\s]+$/i.test(logoUrl)) ||
    (contactEmail && !EMAIL_PATTERN.test(contactEmail)) ||
    !defaultLanguage ||
    availableLanguages.length === 0 ||
    !availableLanguages.includes(defaultLanguage) ||
    whatsappNumber === null ||
    !coursesVisibility
  ) {
    return { ok: false, error: "validation" };
  }

  const entries: Array<[string, string]> = [
    [SETTING_KEYS.academyName, academyName],
    [SETTING_KEYS.logoUrl, logoUrl],
    [SETTING_KEYS.contactEmail, contactEmail],
    [SETTING_KEYS.contactPhone, contactPhone],
    [SETTING_KEYS.whatsappNumber, whatsappNumber ?? ""],
    [SETTING_KEYS.defaultLanguage, defaultLanguage],
    [SETTING_KEYS.availableLanguages, availableLanguages.join(",")],
    [SETTING_KEYS.maintenanceMode, input?.maintenanceMode === true ? "1" : "0"],
    [SETTING_KEYS.coursesVisibility, coursesVisibility],
  ];

  const now = new Date().toISOString();
  try {
    const { error } = await getServiceClient()
      .from("academy_settings")
      .upsert(
        entries.map(([key, value]) => ({ key, value, updated_at: now })),
        { onConflict: "key" },
      );
    throwIfError(error, "Failed to update academy settings");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.settingsUpdated, "settings", null, {
      maintenance: input?.maintenanceMode === true,
      coursesVisibility,
    });
  } catch {
    return { ok: false, error: "unexpected" };
  }

  await createAdminNotification({
    type: "system",
    title: "Academy settings updated",
    message: `${admin.fullName} updated the academy settings.`,
    entityType: "settings",
  });

  return { ok: true };
}

export async function updateSiteContent(input: unknown): Promise<SiteMutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const normalized = normalizeSiteContent(input);
  const now = new Date().toISOString();

  // Reject content that is structurally invalid: ids must be unique and FAQ
  // entries need at least a question in one language.
  const faqIds = new Set<string>();
  for (const item of normalized.faq) {
    if (faqIds.has(item.id) || !hasAnyLocalized(item.question)) {
      return { ok: false, error: "validation" };
    }
    faqIds.add(item.id);
  }
  const testimonialIds = new Set<string>();
  for (const item of normalized.testimonials) {
    if (
      testimonialIds.has(item.id) ||
      !item.name.trim() ||
      !hasAnyLocalized(item.quote)
    ) {
      return { ok: false, error: "validation" };
    }
    testimonialIds.add(item.id);
  }

  const payload: SiteContent = { ...normalized, updatedAt: now };
  try {
    const { error } = await getServiceClient()
      .from("site_content")
      .upsert({ key: "site_content", value: payload, updated_at: now }, { onConflict: "key" });
    throwIfError(error, "Failed to update website content");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.contentUpdated, "site_content", null, {
      faqCount: payload.faq.length,
      testimonialCount: payload.testimonials.length,
    });
  } catch {
    return { ok: false, error: "unexpected" };
  }

  return { ok: true };
}

/** Locale fallback for the default language setting. */
export function resolveSupportedLocale(locale: string, settings: AcademySettings): Locale {
  const supported = settings.availableLanguages;
  if (supported.includes(locale as SupportedLanguage)) return locale as Locale;
  return settings.defaultLanguage;
}
