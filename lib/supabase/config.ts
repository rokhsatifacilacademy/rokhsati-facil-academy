import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type SupabaseConfig = {
  url: string;
  publicKey: string;
  secretKey: string | null;
};

/**
 * Only service-role credentials may be used for privileged admin calls.
 * Supabase's current secret keys start with `sb_secret_`; legacy service-role
 * JWTs carry `"role":"service_role"`. A legacy anon JWT mistakenly placed in
 * `SUPABASE_SECRET_KEY` must not be treated as privileged.
 */
export function isPrivilegedSupabaseKey(value: string | null): boolean {
  if (!value) return false;
  if (value.startsWith("sb_secret_")) return true;

  const parts = value.split(".");
  if (parts.length !== 3) return false;

  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      role?: unknown;
    };
    return payload.role === "service_role";
  } catch {
    return false;
  }
}

function normalizeUrl(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;

  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Reads Supabase credentials on the server only.
 *
 * `SUPABASE_PUBLISHABLE_KEY` is the current official name; the legacy
 * `SUPABASE_ANON_KEY` is accepted for existing projects. `SUPABASE_SECRET_KEY`
 * is privileged and is never used by a browser client.
 */
export function getSupabaseConfig(): SupabaseConfig | null {
  const url = normalizeUrl(process.env.SUPABASE_URL);
  const rawSecretKey = process.env.SUPABASE_SECRET_KEY?.trim() || null;
  const secretKey = isPrivilegedSupabaseKey(rawSecretKey) ? rawSecretKey : null;
  const publicKey =
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    // Minimal two-variable setups are supported, but separate keys are safer:
    // auth calls then use the secret key only on the server.
    rawSecretKey;

  if (!url || !publicKey) {
    return null;
  }

  return { url, publicKey, secretKey };
}

export function isSupabaseAuthConfigured() {
  return getSupabaseConfig() !== null;
}

export function isSupabaseAdminConfigured() {
  return getSupabaseConfig()?.secretKey != null;
}

const SERVER_AUTH_OPTIONS = {
  autoRefreshToken: false,
  persistSession: false,
  detectSessionInUrl: false,
} as const;

/** Auth client used for password sign-in and refresh-token rotation. */
export function createSupabaseAuthClient(): SupabaseClient {
  const config = getSupabaseConfig();

  if (!config) {
    throw new Error("Supabase is not configured.");
  }

  return createClient(config.url, config.publicKey, {
    auth: SERVER_AUTH_OPTIONS,
    global: {
      headers: {
        "X-Client-Info": "rokhsati-server-auth",
      },
    },
  });
}

/**
 * Privileged client for server-only admin provisioning. It bypasses RLS, so
 * callers must only pass values derived from verified server-side state.
 */
export function createSupabaseAdminClient(): SupabaseClient {
  const config = getSupabaseConfig();

  if (!config?.secretKey) {
    throw new Error("Supabase admin credentials are not configured.");
  }

  return createClient(config.url, config.secretKey, {
    auth: SERVER_AUTH_OPTIONS,
    global: {
      headers: {
        "X-Client-Info": "rokhsati-server-admin",
      },
    },
  });
}

/** Client scoped to a verified Supabase access token, so RLS applies. */
export function createSupabaseUserClient(accessToken: string): SupabaseClient {
  const config = getSupabaseConfig();

  if (!config) {
    throw new Error("Supabase is not configured.");
  }

  return createClient(config.url, config.publicKey, {
    auth: SERVER_AUTH_OPTIONS,
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "X-Client-Info": "rokhsati-server-user",
      },
    },
  });
}
