import "server-only";

import type { PreferredLanguage } from "@/lib/auth/session";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
  isSupabaseAdminConfigured,
} from "./config";

export type ProfileStatus = "active" | "pending" | "suspended" | "inactive";

export type EnsureProfileInput = {
  userId: string;
  email: string;
  fullName: string;
  preferredLanguage: PreferredLanguage;
  status: ProfileStatus;
  accessToken?: string;
};

/**
 * Creates or updates the student's Supabase profile. The user id must come from
 * a verified Supabase session, never from a form field.
 *
 * The service-role client is used when available so `status` stays in sync.
 * Without it, the authenticated client can update only its own profile fields
 * allowed by the migration's column grants and RLS policies.
 */
export async function ensureSupabaseStudentProfile(input: EnsureProfileInput): Promise<boolean> {
  try {
    if (isSupabaseAdminConfigured()) {
      const admin = createSupabaseAdminClient();
      const { error } = await admin.from("student_profiles").upsert(
        {
          id: input.userId,
          full_name: input.fullName,
          email: input.email,
          status: input.status,
          preferred_language: input.preferredLanguage,
        },
        { onConflict: "id" },
      );

      return !error;
    }

    if (!input.accessToken) {
      return false;
    }

    const client = createSupabaseUserClient(input.accessToken);
    const { data, error } = await client
      .from("student_profiles")
      .update({
        full_name: input.fullName,
        preferred_language: input.preferredLanguage,
      })
      .eq("id", input.userId)
      .select("id")
      .maybeSingle();

    if (error) {
      return false;
    }

    if (data) {
      return true;
    }

    const { error: insertError } = await client.from("student_profiles").insert({
      id: input.userId,
      full_name: input.fullName,
      email: input.email,
      preferred_language: input.preferredLanguage,
    });

    return !insertError;
  } catch {
    return false;
  }
}

/** Best-effort profile detail sync after an administrator edits a student. */
export async function updateSupabaseProfileDetails(
  userId: string,
  input: { fullName: string; email: string; preferredLanguage: PreferredLanguage },
) {
  if (!isSupabaseAdminConfigured()) {
    return false;
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin
      .from("student_profiles")
      .update({
        full_name: input.fullName,
        email: input.email,
        preferred_language: input.preferredLanguage,
      })
      .eq("id", userId);
    return !error;
  } catch {
    return false;
  }
}

/** Best-effort status sync for the admin lifecycle actions. */
export async function updateSupabaseProfileStatus(userId: string, status: ProfileStatus) {
  if (!isSupabaseAdminConfigured()) {
    return false;
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("student_profiles").update({ status }).eq("id", userId);

    return !error;
  } catch {
    return false;
  }
}

/**
 * Best-effort role sync for RLS. The local verified session is the app's
 * authorization source; the Supabase profile role mirrors it for RLS policies.
 * Only server-side admin operations may call this function.
 */
export async function updateSupabaseProfileRole(userId: string, role: "admin" | "student") {
  if (!isSupabaseAdminConfigured()) {
    return false;
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("student_profiles").update({ role }).eq("id", userId);

    return !error;
  } catch {
    return false;
  }
}
