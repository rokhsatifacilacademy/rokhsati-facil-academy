"use server";

import { redirect } from "next/navigation";

import { validateNewPassword } from "@/lib/auth/password";
import {
  buildLoginRateLimitKey,
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordLoginFailure,
} from "@/lib/auth/rate-limit";
import { getDefaultDashboardPath, safeNextPath } from "@/lib/auth/redirects";
import {
  createSession,
  destroyCurrentSession,
  getClientIp,
  getClientUserAgent,
  getCurrentUser,
  revokeUserSessions,
} from "@/lib/auth/session";
import { AUDIT_ACTIONS, writeAuditLog } from "@/lib/data/audit";
import { findUserById, findUserForLogin, getPublicUserById, updateLastLogin } from "@/lib/data/users";
import { resolveLocale } from "@/lib/locale";
import { isSupabaseAuthConfigured } from "@/lib/supabase/config";
import { getServiceClient, throwIfError } from "@/lib/supabase/data";
import { ensureSupabaseStudentProfile } from "@/lib/supabase/profiles";
import { signInWithSupabase, updateSupabasePassword } from "@/lib/supabase/auth";

export type LoginErrorCode =
  | "required"
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "inactive"
  | "suspended"
  | "rateLimited"
  | "network"
  | "unexpected";

export type LoginState = {
  error: LoginErrorCode | null;
  identifier: string;
};

function isNextRedirect(error: unknown) {
  return (
    error !== null &&
    typeof error === "object" &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

function studentDestination(locale: string, nextPath: string | null) {
  if (nextPath && !nextPath.startsWith(`/${locale}/admin`)) {
    return nextPath;
  }
  return `/${locale}/dashboard`;
}

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const locale = resolveLocale(formData.get("locale"));
  const identifier = String(formData.get("identifier") ?? "")
    .trim()
    .slice(0, 320);
  const password = String(formData.get("password") ?? "").slice(0, 256);
  const remember = formData.get("remember") === "1";
  const nextPath = safeNextPath(formData.get("next"), locale);

  if (!identifier || !password) {
    return { error: "required", identifier };
  }

  if (!isSupabaseAuthConfigured()) {
    return { error: "unexpected", identifier };
  }

  try {
    const ip = await getClientIp();
    const rateLimitKey = buildLoginRateLimitKey(ip, identifier);
    const rateLimit = await checkLoginRateLimit(rateLimitKey);

    if (rateLimit.blocked) {
      return { error: "rateLimited", identifier };
    }

    // Profiles are the single account source. Resolve email/username to the
    // profile's canonical email before authenticating with Supabase Auth.
    const knownProfile = await findUserForLogin(identifier);
    const email = knownProfile?.email ?? (identifier.includes("@") ? identifier : null);

    if (!email) {
      await recordLoginFailure(rateLimitKey);
      return { error: "invalidCredentials", identifier };
    }

    const supabaseResult = await signInWithSupabase(email, password);

    if (!supabaseResult.ok) {
      const supabaseError = supabaseResult.error;

      if (
        supabaseError === "emailNotConfirmed" ||
        supabaseError === "suspended" ||
        supabaseError === "rateLimited"
      ) {
        return { error: supabaseError, identifier };
      }

      if (supabaseError === "network" || supabaseError === "unexpected") {
        return { error: supabaseError, identifier };
      }

      await recordLoginFailure(rateLimitKey);
      return { error: "invalidCredentials", identifier };
    }

    let profile = await findUserById(supabaseResult.user.id);

    if (!profile) {
      // Older Supabase Auth users may predate the profile trigger. Create the
      // missing profile from the verified Auth identity, then re-read it.
      await ensureSupabaseStudentProfile({
        userId: supabaseResult.user.id,
        email: supabaseResult.user.email,
        fullName:
          supabaseResult.user.fullName ??
          supabaseResult.user.email.split("@")[0]?.trim() ??
          "Student",
        preferredLanguage: supabaseResult.user.preferredLanguage ?? locale,
        status: "active",
        accessToken: supabaseResult.session.accessToken,
      });
      profile = await findUserById(supabaseResult.user.id);
    }

    if (!profile) {
      await recordLoginFailure(rateLimitKey);
      return { error: "invalidCredentials", identifier };
    }

    if (profile.status === "PENDING") {
      return { error: "inactive", identifier };
    }

    if (profile.status === "SUSPENDED" || profile.status === "INACTIVE") {
      return { error: "suspended", identifier };
    }

    // Best-effort sync of Auth metadata -> profile. Never overwrites the
    // profile's authoritative role/status; only ensures the row stays aligned.
    await ensureSupabaseStudentProfile({
      userId: supabaseResult.user.id,
      email: profile.email,
      fullName: profile.full_name,
      preferredLanguage: profile.preferred_language,
      status: "active",
      accessToken: supabaseResult.session.accessToken,
    });

    await createSession({
      userId: profile.id,
      sessionVersion: profile.session_version,
      remember,
      ip,
      userAgent: await getClientUserAgent(),
      supabase: {
        userId: supabaseResult.user.id,
        accessToken: supabaseResult.session.accessToken,
        refreshToken: supabaseResult.session.refreshToken,
        expiresAt: supabaseResult.session.expiresAt,
      },
    });
    await updateLastLogin(profile.id);
    await clearLoginRateLimit(rateLimitKey);

    if (profile.role === "ADMIN") {
      redirect(
        nextPath?.startsWith(`/${locale}/admin`)
          ? nextPath
          : getDefaultDashboardPath(locale, "ADMIN"),
      );
    }

    if (profile.must_change_password) {
      redirect(`/${locale}/student/account?password=required`);
    }

    redirect(studentDestination(locale, nextPath));
  } catch (error) {
    // Next.js redirects are thrown as control-flow errors; let them propagate.
    if (isNextRedirect(error)) {
      throw error;
    }

    return { error: "unexpected", identifier };
  }
}

export async function logoutAction(formData: FormData) {
  const locale = resolveLocale(formData.get("locale"));
  await destroyCurrentSession();
  redirect(`/${locale}`);
}

export type ChangePasswordErrorCode =
  "required" | "weak" | "mismatch" | "same" | "currentIncorrect" | "unauthorized" | "unexpected";

export type ChangePasswordState = {
  status: "idle" | "success" | "error";
  error: ChangePasswordErrorCode | null;
};

export async function changePasswordAction(
  _previousState: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const locale = resolveLocale(formData.get("locale"));
  const currentPassword = String(formData.get("currentPassword") ?? "").slice(0, 256);
  const newPassword = String(formData.get("newPassword") ?? "").slice(0, 256);
  const confirmPassword = String(formData.get("confirmPassword") ?? "").slice(0, 256);

  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", error: "unauthorized" };
  }

  if (!currentPassword || !newPassword || !confirmPassword) {
    return { status: "error", error: "required" };
  }

  const policyError = validateNewPassword(newPassword, confirmPassword, currentPassword);
  if (policyError) {
    return { status: "error", error: policyError };
  }

  const dbUser = await getPublicUserById(user.id);
  if (!dbUser) {
    return { status: "error", error: "unauthorized" };
  }

  // All accounts authenticate through Supabase Auth; verify the current
  // password and update it there first.
  const result = await updateSupabasePassword({
    email: user.email,
    currentPassword,
    newPassword,
  });

  if (!result.ok) {
    return {
      status: "error",
      error: result.error === "currentIncorrect" ? "currentIncorrect" : "unexpected",
    };
  }

  try {
    const now = new Date().toISOString();
    const { error } = await getServiceClient()
      .from("student_profiles")
      .update({
        must_change_password: false,
        password_changed_at: now,
        updated_at: now,
      })
      .eq("id", user.id);
    throwIfError(error, "Failed to update password metadata");

    // Keep the current session valid; every other session is revoked.
    await revokeUserSessions(user.id, user.sessionId);
    await writeAuditLog(user.id, AUDIT_ACTIONS.studentPasswordChanged, "user", user.id);

    // `locale` is validated by resolveLocale above; the client decides whether
    // to reload the dashboard after a forced password change.
    void locale;

    return { status: "success", error: null };
  } catch {
    return { status: "error", error: "unexpected" };
  }
}
