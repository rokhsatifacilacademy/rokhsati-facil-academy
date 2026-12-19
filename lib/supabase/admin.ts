import "server-only";

import type { PreferredLanguage } from "@/lib/auth/session";
import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "./config";

export type CreateSupabaseStudentResult =
  { ok: true; userId: string } | { ok: false; error: "emailTaken" | "unexpected" };

function isDuplicateEmail(message: string | undefined) {
  const normalized = message?.toLowerCase() ?? "";
  return (
    normalized.includes("already been registered") ||
    normalized.includes("already registered") ||
    normalized.includes("email exists") ||
    normalized.includes("user already exists")
  );
}

/**
 * Creates a real Supabase Auth student. The administrator still activates the
 * local account, which is the app's authorization switch.
 */
export async function createSupabaseStudent(input: {
  email: string;
  password: string;
  fullName: string;
  preferredLanguage: PreferredLanguage;
}): Promise<CreateSupabaseStudentResult> {
  if (!isSupabaseAdminConfigured()) {
    return { ok: false, error: "unexpected" };
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.fullName,
        preferred_language: input.preferredLanguage,
      },
      app_metadata: {
        student_status: "pending",
      },
    });

    if (error) {
      return {
        ok: false,
        error: isDuplicateEmail(error.message) ? "emailTaken" : "unexpected",
      };
    }

    if (!data.user) {
      return { ok: false, error: "unexpected" };
    }

    return { ok: true, userId: data.user.id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateSupabaseStudentPassword(userId: string, password: string) {
  if (!isSupabaseAdminConfigured()) {
    return false;
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    return !error;
  } catch {
    return false;
  }
}

/** Best-effort email sync for a linked Supabase Auth student. */
export async function updateSupabaseStudentEmail(userId: string, email: string) {
  if (!isSupabaseAdminConfigured()) {
    return false;
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.auth.admin.updateUserById(userId, {
      email,
      email_confirm: true,
    });
    return !error;
  } catch {
    return false;
  }
}

/** Removes an orphaned Supabase user if the local transaction cannot commit. */
export async function deleteSupabaseStudent(userId: string) {
  if (!isSupabaseAdminConfigured()) {
    return false;
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.auth.admin.deleteUser(userId);
    return !error;
  } catch {
    return false;
  }
}
