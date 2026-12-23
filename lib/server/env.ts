import "server-only";

import { isPrivilegedSupabaseKey } from "@/lib/supabase/config";
import { DEFAULT_LESSON_VIDEO_MAX_BYTES, STORAGE_BUCKET_MAX_BYTES } from "@/lib/supabase/storage";

/**
 * Server-only environment validation.
 *
 * Runs once when a new Next.js server instance starts (see `instrumentation.ts`)
 * so misconfigured deployments fail fast instead of leaking credentials or
 * serving broken uploads. Error messages never include variable values.
 */

const MIN_SIGNED_URL_TTL_SECONDS = 30;
const MAX_SIGNED_URL_TTL_SECONDS = 600;
const MIN_VIDEO_MAX_BYTES = 1024 * 1024;
const MIN_AUTH_SECRET_LENGTH = 32;

/** Variables that would ship secrets to the browser bundle. */
const FORBIDDEN_BROWSER_ENV_VARS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_SECRET_KEY",
  "NEXT_PUBLIC_AUTH_SECRET",
] as const;

type EnvRecord = Record<string, string | undefined>;

function trimmed(env: EnvRecord, key: string): string {
  return env[key]?.trim() ?? "";
}

function parseBoundedInteger(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function collectServerEnvErrors(env: EnvRecord = process.env): string[] {
  const errors: string[] = [];
  const isProduction = trimmed(env, "NODE_ENV") === "production";

  for (const key of FORBIDDEN_BROWSER_ENV_VARS) {
    if (trimmed(env, key)) {
      errors.push(`${key} must not be set: Supabase and encryption secrets are server-only.`);
    }
  }

  const supabaseUrlRaw = trimmed(env, "SUPABASE_URL");
  const publishableKey =
    trimmed(env, "SUPABASE_PUBLISHABLE_KEY") || trimmed(env, "SUPABASE_ANON_KEY");
  const secretKeyRaw = trimmed(env, "SUPABASE_SECRET_KEY");

  if (supabaseUrlRaw) {
    try {
      const url = new URL(supabaseUrlRaw);
      if (url.protocol !== "https:" && url.protocol !== "http:") {
        errors.push("SUPABASE_URL must be an http(s) URL.");
      } else if (isProduction && url.protocol !== "https:") {
        errors.push("SUPABASE_URL must use https in production.");
      }
    } catch {
      errors.push("SUPABASE_URL is not a valid URL.");
    }
  }

  if (secretKeyRaw) {
    if (!isPrivilegedSupabaseKey(secretKeyRaw)) {
      errors.push(
        "SUPABASE_SECRET_KEY must be a privileged service-role/secret key, not a publishable or anon key.",
      );
    }
    if (publishableKey && secretKeyRaw === publishableKey) {
      errors.push(
        "SUPABASE_SECRET_KEY must be different from the publishable/anon key (least privilege).",
      );
    }
  }

  const hasSupabaseKey = Boolean(publishableKey || secretKeyRaw);
  if (supabaseUrlRaw && !hasSupabaseKey) {
    errors.push(
      "SUPABASE_URL is set but no SUPABASE_PUBLISHABLE_KEY/SUPABASE_SECRET_KEY is configured.",
    );
  }
  if (!supabaseUrlRaw && hasSupabaseKey) {
    errors.push("Supabase keys are configured but SUPABASE_URL is missing.");
  }
  if (!publishableKey && secretKeyRaw) {
    // Documented minimal setup still works, but production should keep the
    // least-privileged key separate. Surfaced as a startup error so an
    // accidental secret-only browser config is never silently accepted.
    if (isProduction) {
      errors.push(
        "SUPABASE_PUBLISHABLE_KEY is required in production; keep SUPABASE_SECRET_KEY server-side only.",
      );
    }
  }

  const authSecret = trimmed(env, "AUTH_SECRET");
  if (authSecret && authSecret.length < MIN_AUTH_SECRET_LENGTH) {
    errors.push(`AUTH_SECRET must be at least ${MIN_AUTH_SECRET_LENGTH} characters.`);
  }
  if (isProduction && supabaseUrlRaw && hasSupabaseKey && !authSecret) {
    errors.push("AUTH_SECRET is required in production to encrypt server-side Supabase sessions.");
  }

  const cookieSecure = trimmed(env, "AUTH_COOKIE_SECURE");
  if (cookieSecure && cookieSecure !== "true" && cookieSecure !== "false") {
    errors.push('AUTH_COOKIE_SECURE must be "true" or "false" when set.');
  }

  const rawVideoMax = trimmed(env, "LESSON_VIDEO_MAX_BYTES");
  if (rawVideoMax) {
    const parsed = parseBoundedInteger(rawVideoMax);
    if (parsed === null || parsed < MIN_VIDEO_MAX_BYTES || parsed > STORAGE_BUCKET_MAX_BYTES) {
      errors.push(
        `LESSON_VIDEO_MAX_BYTES must be an integer between ${MIN_VIDEO_MAX_BYTES} and ${STORAGE_BUCKET_MAX_BYTES} (private bucket limit).`,
      );
    }
  }

  const rawTtl = trimmed(env, "LESSON_SIGNED_URL_TTL_SECONDS");
  if (rawTtl) {
    const parsed = parseBoundedInteger(rawTtl);
    if (
      parsed === null ||
      parsed < MIN_SIGNED_URL_TTL_SECONDS ||
      parsed > MAX_SIGNED_URL_TTL_SECONDS
    ) {
      errors.push(
        `LESSON_SIGNED_URL_TTL_SECONDS must be an integer between ${MIN_SIGNED_URL_TTL_SECONDS} and ${MAX_SIGNED_URL_TTL_SECONDS}.`,
      );
    }
  }

  return errors;
}

export function validateServerEnv(env: EnvRecord = process.env): void {
  const errors = collectServerEnvErrors(env);
  if (errors.length === 0) return;

  const summary = errors.map((message) => `  - ${message}`).join("\n");
  throw new Error(`Invalid server environment configuration:\n${summary}`);
}

/** Safe diagnostic summary for startup logs; never contains values. */
export function describeServerEnv(): {
  videoMaxBytes: number;
  signedUrlTtlSeconds: number;
  supabaseConfigured: boolean;
  supabaseAdminConfigured: boolean;
} {
  const rawVideoMax = trimmed(process.env, "LESSON_VIDEO_MAX_BYTES");
  const parsedVideoMax = rawVideoMax ? parseBoundedInteger(rawVideoMax) : null;
  const rawTtl = trimmed(process.env, "LESSON_SIGNED_URL_TTL_SECONDS");
  const parsedTtl = rawTtl ? parseBoundedInteger(rawTtl) : null;
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim() || "";

  return {
    videoMaxBytes:
      parsedVideoMax !== null &&
      parsedVideoMax >= MIN_VIDEO_MAX_BYTES &&
      parsedVideoMax <= STORAGE_BUCKET_MAX_BYTES
        ? parsedVideoMax
        : DEFAULT_LESSON_VIDEO_MAX_BYTES,
    signedUrlTtlSeconds: parsedTtl ?? 300,
    supabaseConfigured: Boolean(
      process.env.SUPABASE_URL?.trim() &&
      (process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
        process.env.SUPABASE_ANON_KEY?.trim() ||
        secretKey),
    ),
    supabaseAdminConfigured: Boolean(
      process.env.SUPABASE_URL?.trim() && isPrivilegedSupabaseKey(secretKey),
    ),
  };
}
