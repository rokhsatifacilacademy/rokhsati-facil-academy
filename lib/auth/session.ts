import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cache } from "react";
import { io } from "next/cache";
import { cookies, headers } from "next/headers";

import { decryptAuthToken, encryptAuthToken } from "@/lib/auth/crypto";
import { refreshSupabaseSession } from "@/lib/supabase/auth";
import {
  getServiceClient,
  isUuid,
  mapRoleFromDb,
  mapStatusFromDb,
  throwIfError,
  toIso,
  toIsoRequired,
} from "@/lib/supabase/data";

export const SESSION_COOKIE_NAME = "rokhsati_session";

/** "Recordarme" keeps the session for 30 days; otherwise 12 hours. */
export const REMEMBER_SESSION_SECONDS = 30 * 24 * 60 * 60;
export const SHORT_SESSION_SECONDS = 12 * 60 * 60;

const SESSION_TOKEN_BYTES = 32;
const REFRESH_WINDOW_SECONDS = 120;

export type UserRole = "STUDENT" | "ADMIN";
export type UserStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "INACTIVE";
export type PreferredLanguage = "es" | "fr" | "ar";
export type AuthProvider = "local" | "supabase";

export type AuthUser = {
  id: string;
  sessionId: string;
  role: UserRole;
  fullName: string;
  email: string;
  username: string | null;
  status: UserStatus;
  preferredLanguage: PreferredLanguage;
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  supabaseUserId: string | null;
  authProvider: AuthProvider;
};

type SessionRow = {
  id: string;
  user_id: string;
  session_version: number;
  expires_at: string;
};

type ProfileRow = {
  id: string;
  role: string;
  full_name: string;
  email: string;
  username: string | null;
  status: string;
  preferred_language: PreferredLanguage;
  must_change_password: boolean;
  session_version: number;
  created_at: string;
  last_login_at: string | null;
};

type SupabaseAuthSessionRow = {
  session_id: string;
  supabase_user_id: string;
  access_token_encrypted: string;
  refresh_token_encrypted: string;
  expires_at: number;
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function shouldUseSecureCookies() {
  const override = process.env.AUTH_COOKIE_SECURE?.trim().toLowerCase();
  if (override === "false") return false;
  if (override === "true") return true;
  return process.env.NODE_ENV === "production";
}

export async function getClientIp() {
  const store = await headers();
  const forwarded = store.get("x-forwarded-for");
  const realIp = store.get("x-real-ip");
  const candidate = forwarded?.split(",")[0]?.trim() || realIp?.trim() || "unknown";
  return candidate.slice(0, 80);
}

export async function getClientUserAgent() {
  const store = await headers();
  return store.get("user-agent")?.slice(0, 300) ?? null;
}

async function deleteSessionById(sessionId: string) {
  try {
    await getServiceClient().from("sessions").delete().eq("id", sessionId);
  } catch {
    // Best-effort cleanup; an invalid session is still rejected below.
  }
}

/**
 * Reads the signed-in user from the opaque session cookie.
 *
 * Every session is validated against Supabase on each request. Supabase Auth
 * tokens live encrypted in the server-side `supabase_auth_sessions` table and
 * are refreshed here, never in the browser.
 */
export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token || token.length < 32 || token.length > 128) {
    return null;
  }

  // With Partial Prefetching, `cookies()` can resolve during a runtime
  // prerender. Stop the prerender before reading the current time or querying
  // Supabase.
  await io();
  const now = new Date().toISOString();

  let session: SessionRow | null = null;
  let profile: ProfileRow | null = null;
  let authSession: SupabaseAuthSessionRow | null = null;

  try {
    const client = getServiceClient();
    const { data: sessionData, error: sessionError } = await client
      .from("sessions")
      .select("id, user_id, session_version, expires_at")
      .eq("token_hash", hashToken(token))
      .gt("expires_at", now)
      .maybeSingle();

    throwIfError(sessionError, "Failed to load session");
    session = (sessionData as SessionRow | null) ?? null;
    if (!session) {
      return null;
    }

    if (!isUuid(session.user_id)) {
      await deleteSessionById(session.id);
      return null;
    }

    const { data: profileData, error: profileError } = await client
      .from("student_profiles")
      .select(
        `id, role, full_name, email, username, status, preferred_language,
         must_change_password, session_version, created_at, last_login_at`,
      )
      .eq("id", session.user_id)
      .maybeSingle();

    throwIfError(profileError, "Failed to load profile");
    profile = (profileData as ProfileRow | null) ?? null;

    if (
      !profile ||
      String(profile.status).toLowerCase() !== "active" ||
      Number(profile.session_version) !== Number(session.session_version)
    ) {
      return null;
    }

    const { data: authData, error: authError } = await client
      .from("supabase_auth_sessions")
      .select(
        "session_id, supabase_user_id, access_token_encrypted, refresh_token_encrypted, expires_at",
      )
      .eq("session_id", session.id)
      .maybeSingle();

    throwIfError(authError, "Failed to load Supabase auth session");
    authSession = (authData as SupabaseAuthSessionRow | null) ?? null;
  } catch {
    return null;
  }

  if (!authSession) {
    await deleteSessionById(session.id);
    return null;
  }

  const accessToken = authSession.access_token_encrypted
    ? decryptAuthToken(authSession.access_token_encrypted)
    : null;
  const refreshToken = authSession.refresh_token_encrypted
    ? decryptAuthToken(authSession.refresh_token_encrypted)
    : null;

  if (!accessToken || !refreshToken) {
    await deleteSessionById(session.id);
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expiresAt = Number(authSession.expires_at ?? 0);

  if (!Number.isFinite(expiresAt) || expiresAt <= nowSeconds + REFRESH_WINDOW_SECONDS) {
    const refreshed = await refreshSupabaseSession(refreshToken);

    if (!refreshed.ok) {
      if (refreshed.error === "invalid") {
        // The refresh token was revoked or expired. Treat the session as
        // logged out and remove it so the navbar returns to Login.
        await deleteSessionById(session.id);
        return null;
      }
      // Network failure: keep the local session until its own expiry and
      // retry the Supabase refresh on the next request.
    } else {
      try {
        const client = getServiceClient();
        const updatedAt = new Date().toISOString();

        const { error } = await client
          .from("supabase_auth_sessions")
          .update({
            access_token_encrypted: encryptAuthToken(refreshed.session.accessToken),
            refresh_token_encrypted: encryptAuthToken(refreshed.session.refreshToken),
            expires_at: refreshed.session.expiresAt,
            updated_at: updatedAt,
          })
          .eq("session_id", session.id);

        if (error) {
          throw error;
        }

        // Keep the profile details aligned with the identity metadata after a
        // token refresh. Best-effort: a conflicting email must not break the
        // refresh itself.
        const nextFullName = refreshed.user.fullName?.trim() || profile.full_name;
        const nextEmail = refreshed.user.email.trim() || profile.email;
        if (nextFullName !== profile.full_name || nextEmail !== profile.email) {
          const { error: profileUpdateError } = await client
            .from("student_profiles")
            .update({
              full_name: nextFullName,
              email: nextEmail,
              updated_at: updatedAt,
            })
            .eq("id", profile.id);

          if (!profileUpdateError) {
            profile.full_name = nextFullName;
            profile.email = nextEmail;
          }
        }
      } catch {
        // Token rotation errors must not crash a request; the existing session
        // remains valid until it expires or is revoked.
      }
    }
  }

  return {
    id: profile.id,
    sessionId: session.id,
    role: mapRoleFromDb(profile.role),
    fullName: profile.full_name,
    email: profile.email,
    username: profile.username,
    status: mapStatusFromDb(profile.status),
    preferredLanguage: profile.preferred_language,
    mustChangePassword: profile.must_change_password === true,
    createdAt: toIsoRequired(profile.created_at),
    lastLoginAt: toIso(profile.last_login_at),
    supabaseUserId: authSession.supabase_user_id || profile.id,
    authProvider: "supabase",
  };
});

type CreateSessionInput = {
  userId: string;
  sessionVersion: number;
  remember: boolean;
  ip?: string | null;
  userAgent?: string | null;
  supabase: {
    userId: string;
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
  };
};

export async function createSession({
  userId,
  sessionVersion,
  remember,
  ip,
  userAgent,
  supabase,
}: CreateSessionInput) {
  if (!isUuid(userId) || !isUuid(supabase.userId)) {
    throw new Error("Invalid session user id.");
  }

  const client = getServiceClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const lifetimeSeconds = remember ? REMEMBER_SESSION_SECONDS : SHORT_SESSION_SECONDS;
  const expiresAt = new Date(now.getTime() + lifetimeSeconds * 1000).toISOString();
  const token = randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
  const sessionId = randomUUID();

  // Expired sessions are removed opportunistically; ignore cleanup failures so
  // they never block a new login.
  await client.from("sessions").delete().lte("expires_at", nowIso);

  const { error: sessionError } = await client.from("sessions").insert({
    id: sessionId,
    token_hash: hashToken(token),
    user_id: userId,
    remember,
    session_version: sessionVersion,
    expires_at: expiresAt,
    created_at: nowIso,
    last_seen_at: nowIso,
    ip: ip ?? null,
    user_agent: userAgent ?? null,
  });

  throwIfError(sessionError, "Failed to create session");

  const { error: authSessionError } = await client.from("supabase_auth_sessions").insert({
    session_id: sessionId,
    supabase_user_id: supabase.userId,
    access_token_encrypted: encryptAuthToken(supabase.accessToken),
    refresh_token_encrypted: encryptAuthToken(supabase.refreshToken),
    expires_at: supabase.expiresAt,
    created_at: nowIso,
    updated_at: nowIso,
  });

  if (authSessionError) {
    // Avoid leaving an unusable session row behind when its token row fails.
    await deleteSessionById(sessionId);
    throwIfError(authSessionError, "Failed to store Supabase session");
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(),
    path: "/",
    priority: "high",
    // Remembered sessions persist across browser restarts; otherwise the
    // browser drops the cookie when the session ends while the server caps it
    // at 12 hours.
    ...(remember ? { maxAge: lifetimeSeconds } : {}),
  });

  return { sessionId, expiresAt, remember };
}

export async function destroyCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    try {
      // The supabase_auth_sessions row is removed by the foreign-key cascade.
      await getServiceClient().from("sessions").delete().eq("token_hash", hashToken(token));
    } catch {
      // Clearing the cookie below still logs the browser out.
    }
  }

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(),
    path: "/",
    maxAge: 0,
  });
}

/**
 * Revokes every session for a user (optionally keeping the current one) and
 * bumps sessionVersion so any stale cookie is rejected server-side.
 */
export async function revokeUserSessions(
  userId: string,
  keepSessionId?: string,
): Promise<number | null> {
  if (!isUuid(userId)) {
    return null;
  }

  const client = getServiceClient();
  const { data: user, error } = await client
    .from("student_profiles")
    .select("session_version")
    .eq("id", userId)
    .maybeSingle();

  throwIfError(error, "Failed to load profile session version");
  if (!user) {
    return null;
  }

  const nextVersion = Number((user as { session_version: number }).session_version ?? 0) + 1;
  const now = new Date().toISOString();

  const { error: updateError } = await client
    .from("student_profiles")
    .update({ session_version: nextVersion, updated_at: now })
    .eq("id", userId);
  throwIfError(updateError, "Failed to bump session version");

  if (keepSessionId) {
    const { error: deleteError } = await client
      .from("sessions")
      .delete()
      .eq("user_id", userId)
      .neq("id", keepSessionId);
    throwIfError(deleteError, "Failed to revoke sessions");

    const { error: keepError } = await client
      .from("sessions")
      .update({ session_version: nextVersion })
      .eq("id", keepSessionId);
    throwIfError(keepError, "Failed to update current session");
  } else {
    const { error: deleteError } = await client.from("sessions").delete().eq("user_id", userId);
    throwIfError(deleteError, "Failed to revoke sessions");
  }

  return nextVersion;
}

export function getUserIdFromUnknown(): never {
  throw new Error("Student identity is always derived from the verified session.");
}
