import "server-only";

import { fullNameSchema, normalizeUsername, usernameSchema } from "@/lib/validation";
import { AUDIT_ACTIONS, writeAuditLog } from "@/lib/data/audit";
import {
  escapePostgrestLike,
  getServiceClient,
  isUuid,
  mapRoleFromDb,
  mapStatusFromDb,
  throwIfError,
} from "@/lib/supabase/data";

export type AdminProfileInput = {
  fullName: string;
  preferredLanguage: string;
  username?: string;
};

export type AdminProfileResult =
  | { ok: true }
  | {
      ok: false,
      error: "unauthorized" | "validation" | "notFound" | "unexpected";
      fieldErrors?: {
        fullName?: "required" | "invalid";
        username?: "invalid" | "taken";
        preferredLanguage?: "invalid";
      };
    };

const LANGUAGES = ["es", "fr", "ar"] as const;

/**
 * Updates the signed-in administrator's own profile. Roles and status are
 * never touched here; identity-provider email changes stay in their guarded
 * flows (the login email is the Supabase Auth identity).
 */
export async function updateAdminProfile(
  actorUserId: string,
  input: AdminProfileInput,
): Promise<AdminProfileResult> {
  if (!isUuid(actorUserId)) return { ok: false, error: "unauthorized" };

  let admin:
    | {
        id: string;
        role: string;
        status: string;
        full_name: string;
        email: string;
        username: string | null;
        preferred_language: "es" | "fr" | "ar";
      }
    | undefined;

  try {
    const { data, error } = await getServiceClient()
      .from("student_profiles")
      .select("id, role, status, full_name, email, username, preferred_language")
      .eq("id", actorUserId)
      .maybeSingle();
    throwIfError(error, "Failed to load administrator profile");
    admin = (data as typeof admin) ?? undefined;
  } catch {
    return { ok: false, error: "unexpected" };
  }

  if (
    !admin ||
    mapRoleFromDb(admin.role) !== "ADMIN" ||
    mapStatusFromDb(admin.status) !== "ACTIVE"
  ) {
    return { ok: false, error: "unauthorized" };
  }

  const fieldErrors: NonNullable<Extract<AdminProfileResult, { ok: false }>["fieldErrors"]> = {};

  const rawFullName = String(input?.fullName ?? "").trim();
  if (!rawFullName) fieldErrors.fullName = "required";
  else if (!fullNameSchema.safeParse(rawFullName).success) fieldErrors.fullName = "invalid";

  const rawLanguage = String(input?.preferredLanguage ?? "");
  const preferredLanguage = LANGUAGES.includes(rawLanguage as (typeof LANGUAGES)[number])
    ? (rawLanguage as (typeof LANGUAGES)[number])
    : null;
  if (!preferredLanguage) fieldErrors.preferredLanguage = "invalid";

  const rawUsername = String(input?.username ?? "").trim();
  let username: string | null = null;
  if (rawUsername) {
    const parsedUsername = usernameSchema.safeParse(rawUsername);
    if (!parsedUsername.success) {
      fieldErrors.username = "invalid";
    } else {
      username = normalizeUsername(parsedUsername.data);
    }
  }

  if (!fieldErrors.username && username && username !== admin.username) {
    try {
      const { data: duplicate, error: duplicateError } = await getServiceClient()
        .from("student_profiles")
        .select("id")
        .ilike("username", escapePostgrestLike(username))
        .neq("id", actorUserId)
        .limit(1);
      throwIfError(duplicateError, "Failed to check username availability");
      if ((duplicate ?? []).length > 0) fieldErrors.username = "taken";
    } catch {
      return { ok: false, error: "unexpected" };
    }
  }

  if (Object.keys(fieldErrors).length > 0 || !preferredLanguage) {
    return { ok: false, error: "validation", fieldErrors };
  }

  const fullName = fullNameSchema.parse(rawFullName);
  const now = new Date().toISOString();

  try {
    const { error } = await getServiceClient()
      .from("student_profiles")
      .update({
        full_name: fullName,
        username,
        preferred_language: preferredLanguage,
        updated_at: now,
      })
      .eq("id", actorUserId)
      .eq("role", "admin");
    throwIfError(error, "Failed to update administrator profile");
    await writeAuditLog(actorUserId, AUDIT_ACTIONS.adminProfileUpdated, "user", actorUserId);
  } catch {
    return { ok: false, error: "unexpected" };
  }

  return { ok: true };
}
