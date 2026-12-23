import "server-only";

import type { AuthError, User } from "@supabase/supabase-js";

import type { PreferredLanguage } from "@/lib/auth/session";
import { createSupabaseAdminClient, createSupabaseAuthClient } from "./config";

export type SupabaseAuthUser = {
  id: string;
  email: string;
  fullName: string | null;
  preferredLanguage: PreferredLanguage | null;
};

export type SupabaseSessionTokens = {
  accessToken: string;
  refreshToken: string;
  /** Unix timestamp in seconds, from Supabase. */
  expiresAt: number;
};

export type SupabaseSignInResult =
  | { ok: true; user: SupabaseAuthUser; session: SupabaseSessionTokens }
  | {
      ok: false,
      error:
        | "invalidCredentials"
        | "emailNotConfirmed"
        | "suspended"
        | "rateLimited"
        | "network"
        | "unexpected";
    };

export type SupabaseRefreshResult =
  | { ok: true; user: SupabaseAuthUser; session: SupabaseSessionTokens }
  | { ok: false, error: "invalid" | "network" };

const PREFERRED_LANGUAGES = new Set<PreferredLanguage>(["ar", "es", "fr"]);

function readPreferredLanguage(user: User): PreferredLanguage | null {
  const value = user.user_metadata?.preferred_language;
  return typeof value === "string" && PREFERRED_LANGUAGES.has(value as PreferredLanguage)
    ? (value as PreferredLanguage)
    : null;
}

function readFullName(user: User): string | null {
  const value = user.user_metadata?.full_name;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 160 ? trimmed : null;
}

function toAuthUser(user: User): SupabaseAuthUser | null {
  if (!user.id || !user.email) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    fullName: readFullName(user),
    preferredLanguage: readPreferredLanguage(user),
  };
}

function toSessionTokens(session: {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
}): SupabaseSessionTokens | null {
  if (!session.access_token || !session.refresh_token) {
    return null;
  }

  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt:
      typeof session.expires_at === "number"
        ? session.expires_at
        : Math.floor(Date.now() / 1000) + 3600,
  };
}

function isNetworkError(error: AuthError) {
  const status = error.status ?? 0;

  return (
    error.name === "AuthRetryableFetchError" ||
    status === 0 ||
    status === 408 ||
    status === 429 ||
    status >= 500
  );
}

function mapSignInError(error: AuthError): Extract<SupabaseSignInResult, { ok: false }>["error"] {
  const code = error.code ?? "";
  const message = error.message?.toLowerCase() ?? "";

  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "emailNotConfirmed";
  }

  if (code === "user_banned" || message.includes("banned")) {
    return "suspended";
  }

  if (
    error.status === 429 ||
    code === "over_request_rate_limit" ||
    code === "too_many_requests" ||
    message.includes("rate limit")
  ) {
    return "rateLimited";
  }

  if (
    code === "invalid_credentials" ||
    error.status === 400 ||
    message.includes("invalid login credentials")
  ) {
    return "invalidCredentials";
  }

  if (isNetworkError(error)) {
    return "network";
  }

  return "unexpected";
}

export async function signInWithSupabase(
  email: string,
  password: string,
): Promise<SupabaseSignInResult> {
  try {
    const client = createSupabaseAuthClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });

    if (error) {
      return { ok: false, error: mapSignInError(error) };
    }

    if (!data.user || !data.session) {
      return { ok: false, error: "unexpected" };
    }

    const user = toAuthUser(data.user);
    const session = toSessionTokens(data.session);

    if (!user || !session) {
      return { ok: false, error: "unexpected" };
    }

    return { ok: true, user, session };
  } catch {
    return { ok: false, error: "network" };
  }
}

export async function refreshSupabaseSession(refreshToken: string): Promise<SupabaseRefreshResult> {
  try {
    const client = createSupabaseAuthClient();
    const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken });

    if (error) {
      return { ok: false, error: isNetworkError(error) ? "network" : "invalid" };
    }

    if (!data.user || !data.session) {
      return { ok: false, error: "invalid" };
    }

    const user = toAuthUser(data.user);
    const session = toSessionTokens(data.session);

    if (!user || !session) {
      return { ok: false, error: "invalid" };
    }

    return { ok: true, user, session };
  } catch {
    return { ok: false, error: "network" };
  }
}

export type UpdateSupabasePasswordResult =
  { ok: true } | { ok: false, error: "currentIncorrect" | "network" | "unexpected" };

/**
 * Re-authenticates with the current password before changing it, then updates
 * the Supabase Auth password. The local mirror hash is updated separately.
 */
export async function updateSupabasePassword(input: {
  email: string;
  currentPassword: string;
  newPassword: string;
}): Promise<UpdateSupabasePasswordResult> {
  const verified = await signInWithSupabase(input.email, input.currentPassword);

  if (!verified.ok) {
    if (verified.error === "invalidCredentials") {
      return { ok: false, error: "currentIncorrect" };
    }
    if (verified.error === "network") {
      return { ok: false, error: "network" };
    }
    return { ok: false, error: "unexpected" };
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.auth.admin.updateUserById(verified.user.id, {
      password: input.newPassword,
    });

    if (error) {
      return { ok: false, error: isNetworkError(error) ? "network" : "unexpected" };
    }

    return { ok: true };
  } catch {
    // Fall back to the user-scoped Auth API when a service-role key is not
    // configured. Reuse the session issued by the successful re-authentication
    // so Supabase can verify the password change request.
    try {
      const client = createSupabaseAuthClient();
      const { error: sessionError } = await client.auth.setSession({
        access_token: verified.session.accessToken,
        refresh_token: verified.session.refreshToken,
      });

      if (sessionError) {
        return { ok: false, error: "unexpected" };
      }

      const { error } = await client.auth.updateUser({ password: input.newPassword });

      if (error) {
        return { ok: false, error: isNetworkError(error) ? "network" : "unexpected" };
      }

      return { ok: true };
    } catch {
      return { ok: false, error: "unexpected" };
    }
  }
}
