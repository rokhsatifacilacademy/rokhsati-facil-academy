import "server-only";

import { revokeUserSessions } from "@/lib/auth/session";
import { generateTemporaryPassword } from "@/lib/auth/password";
import { emailSchema, fullNameSchema, normalizeUsername, usernameSchema } from "@/lib/validation";
import { AUDIT_ACTIONS, writeAuditLog, type AuditAction } from "@/lib/data/audit";
import { createAdminNotification } from "@/lib/data/notifications";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import {
  createSupabaseStudent,
  deleteSupabaseStudent,
  updateSupabaseStudentEmail,
  updateSupabaseStudentPassword,
} from "@/lib/supabase/admin";
import {
  escapePostgrestLike,
  getServiceClient,
  isUuid,
  mapRoleFromDb,
  mapStatusFromDb,
  throwIfError,
} from "@/lib/supabase/data";

export type StudentFieldErrors = {
  fullName?: "required" | "invalid";
  email?: "required" | "invalid" | "taken";
  username?: "invalid" | "taken";
  whatsapp?: "invalid";
};

export type CreateStudentResult =
  | { ok: true; studentId: string; tempPassword: string }
  | {
      ok: false;
      error: "unauthorized" | "validation" | "unexpected";
      fieldErrors?: StudentFieldErrors;
    };

export type UpdateStudentResult =
  | { ok: true }
  | {
      ok: false;
      error: "unauthorized" | "notFound" | "validation" | "unexpected";
      fieldErrors?: StudentFieldErrors;
    };

export type StudentStatusResult =
  | { ok: true; status: "ACTIVE" | "SUSPENDED" | "INACTIVE" }
  | { ok: false; error: "unauthorized" | "notFound" | "invalidState" | "unexpected" };

export type ResetStudentPasswordResult =
  | { ok: true; tempPassword: string }
  | { ok: false; error: "unauthorized" | "notFound" | "unexpected" };

type TargetUserRow = {
  id: string;
  role: "STUDENT" | "ADMIN";
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "INACTIVE";
  full_name: string;
  email: string;
  whatsapp: string | null;
  preferred_language: "es" | "fr" | "ar";
  session_version: number;
  activated_at: string | null;
};

const TARGET_COLUMNS = `id, role, status, full_name, email, whatsapp, preferred_language,
  session_version, activated_at`;

function mapTarget(row: {
  id: string;
  role: string;
  status: string;
  full_name: string;
  email: string;
  whatsapp: string | null;
  preferred_language: "es" | "fr" | "ar";
  session_version: number;
  activated_at: string | null;
}): TargetUserRow {
  return {
    id: row.id,
    role: mapRoleFromDb(row.role),
    status: mapStatusFromDb(row.status),
    full_name: row.full_name,
    email: row.email,
    whatsapp: row.whatsapp,
    preferred_language: row.preferred_language,
    session_version: Number(row.session_version ?? 0),
    activated_at: row.activated_at,
  };
}

async function isActiveAdmin(actorUserId: string) {
  if (!isUuid(actorUserId)) return false;
  try {
    const { data, error } = await getServiceClient()
      .from("student_profiles")
      .select("role, status")
      .eq("id", actorUserId)
      .maybeSingle();
    if (error || !data) return false;
    const actor = data as { role: string; status: string };
    return mapRoleFromDb(actor.role) === "ADMIN" && mapStatusFromDb(actor.status) === "ACTIVE";
  } catch {
    return false;
  }
}

async function getStudentTarget(studentId: string): Promise<TargetUserRow | undefined> {
  if (!isUuid(studentId)) return undefined;
  const { data, error } = await getServiceClient()
    .from("student_profiles")
    .select(TARGET_COLUMNS)
    .eq("id", studentId)
    .maybeSingle();
  throwIfError(error, "Failed to load student account");
  if (!data) return undefined;
  const target = mapTarget(data as Parameters<typeof mapTarget>[0]);
  return target.role === "STUDENT" ? target : undefined;
}

async function emailTaken(email: string, excludeId?: string): Promise<boolean> {
  let query = getServiceClient()
    .from("student_profiles")
    .select("id")
    .ilike("email", escapePostgrestLike(email))
    .limit(1);
  if (excludeId) {
    query = query.neq("id", excludeId);
  }
  const { data, error } = await query;
  throwIfError(error, "Failed to check email availability");
  return (data ?? []).length > 0;
}

async function usernameTaken(username: string, excludeId?: string): Promise<boolean> {
  let query = getServiceClient()
    .from("student_profiles")
    .select("id")
    .ilike("username", escapePostgrestLike(username))
    .limit(1);
  if (excludeId) {
    query = query.neq("id", excludeId);
  }
  const { data, error } = await query;
  throwIfError(error, "Failed to check username availability");
  return (data ?? []).length > 0;
}

function isUniqueViolation(error: { code?: string; message?: string } | null) {
  return error?.code === "23505" || /duplicate key/i.test(error?.message ?? "");
}

export async function createStudentAccount(
  actorUserId: string,
  input: {
    fullName: string;
    email: string;
    username?: string;
    whatsapp?: string;
    preferredLanguage?: string;
  },
): Promise<CreateStudentResult> {
  if (!(await isActiveAdmin(actorUserId))) {
    return { ok: false, error: "unauthorized" };
  }

  const fieldErrors: StudentFieldErrors = {};
  const rawFullName = (input.fullName ?? "").trim();
  const rawEmail = (input.email ?? "").trim();
  const rawUsername = (input.username ?? "").trim();

  if (!rawFullName) {
    fieldErrors.fullName = "required";
  } else if (!fullNameSchema.safeParse(rawFullName).success) {
    fieldErrors.fullName = "invalid";
  }

  if (!rawEmail) {
    fieldErrors.email = "required";
  } else if (!emailSchema.safeParse(rawEmail).success) {
    fieldErrors.email = "invalid";
  }

  let username: string | null = null;
  if (rawUsername) {
    const parsedUsername = usernameSchema.safeParse(rawUsername);
    if (!parsedUsername.success) {
      fieldErrors.username = "invalid";
    } else {
      username = normalizeUsername(parsedUsername.data);
    }
  }

  const whatsapp = normalizeWhatsApp(input.whatsapp);
  if (whatsapp === "invalid") {
    fieldErrors.whatsapp = "invalid";
  }

  const allowedLanguages = ["es", "fr", "ar"] as const;
  const rawLanguage = String(input.preferredLanguage ?? "es");
  const preferredLanguage = allowedLanguages.includes(rawLanguage as (typeof allowedLanguages)[number])
    ? (rawLanguage as (typeof allowedLanguages)[number])
    : "es";

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: "validation", fieldErrors };
  }

  const fullName = fullNameSchema.parse(rawFullName);
  const email = emailSchema.parse(rawEmail);

  try {
    if (await emailTaken(email)) {
      return { ok: false, error: "validation", fieldErrors: { email: "taken" } };
    }
    if (username && (await usernameTaken(username))) {
      return { ok: false, error: "validation", fieldErrors: { username: "taken" } };
    }
  } catch {
    return { ok: false, error: "unexpected" };
  }

  if (!isSupabaseAdminConfigured()) {
    return { ok: false, error: "unexpected" };
  }

  const tempPassword = generateTemporaryPassword();
  const created = await createSupabaseStudent({
    email,
    password: tempPassword,
    fullName,
    preferredLanguage,
  });

  if (!created.ok) {
    if (created.error === "emailTaken") {
      return { ok: false, error: "validation", fieldErrors: { email: "taken" } };
    }
    return { ok: false, error: "unexpected" };
  }

  const studentId = created.userId;
  const now = new Date().toISOString();

  try {
    const client = getServiceClient();
    const { error } = await client.from("student_profiles").upsert(
      {
        id: studentId,
        full_name: fullName,
        email,
        role: "student",
        status: "pending",
        preferred_language: preferredLanguage,
        username,
        whatsapp,
        must_change_password: true,
        session_version: 0,
        password_changed_at: now,
        updated_at: now,
      },
      { onConflict: "id" },
    );

    if (error) {
      // Roll back the external Supabase Auth user if the profile could not be
      // created, so no orphaned login remains.
      await deleteSupabaseStudent(studentId);

      if (isUniqueViolation(error)) {
        if (/username/i.test(error.message ?? "")) {
          return { ok: false, error: "validation", fieldErrors: { username: "taken" } };
        }
        return { ok: false, error: "validation", fieldErrors: { email: "taken" } };
      }
      return { ok: false, error: "unexpected" };
    }
  } catch {
    await deleteSupabaseStudent(studentId);
    return { ok: false, error: "unexpected" };
  }

  await writeAuditLog(actorUserId, AUDIT_ACTIONS.studentCreated, "user", studentId, {
    status: "PENDING",
  });

  await createAdminNotification({
    type: "pending",
    title: "New student registration awaiting activation",
    message: `${fullName} (${email}) was added and needs activation.`,
    entityType: "student",
    entityId: studentId,
  });

  return { ok: true, studentId, tempPassword };
}

async function changeStudentStatus(
  actorUserId: string,
  studentId: string,
  targetStatus: "ACTIVE" | "SUSPENDED" | "INACTIVE",
  allowedFrom: Array<"PENDING" | "ACTIVE" | "SUSPENDED" | "INACTIVE">,
  auditAction: AuditAction,
): Promise<StudentStatusResult> {
  if (!(await isActiveAdmin(actorUserId))) {
    return { ok: false, error: "unauthorized" };
  }

  let target: TargetUserRow | undefined;
  try {
    target = await getStudentTarget(studentId);
  } catch {
    return { ok: false, error: "unexpected" };
  }

  if (!target) {
    return { ok: false, error: "notFound" };
  }

  if (target.status === targetStatus) {
    return { ok: true, status: targetStatus };
  }

  if (!allowedFrom.includes(target.status)) {
    return { ok: false, error: "invalidState" };
  }

  const now = new Date().toISOString();

  try {
    const client = getServiceClient();
    const update =
      targetStatus === "ACTIVE"
        ? {
            status: "active",
            activated_at: target.activated_at ?? now,
            updated_at: now,
          }
        : {
            status: targetStatus === "SUSPENDED" ? "suspended" : "inactive",
            updated_at: now,
          };

    const { error } = await client
      .from("student_profiles")
      .update(update)
      .eq("id", studentId);
    throwIfError(error, "Failed to update student status");

    // Suspension/deactivation revokes every existing session and bumps the
    // session version so any cookie still held by the browser is rejected.
    if (targetStatus !== "ACTIVE") {
      await revokeUserSessions(studentId);
    }

    await writeAuditLog(actorUserId, auditAction, "user", studentId, { status: targetStatus });
    return { ok: true, status: targetStatus };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function activateStudent(
  actorUserId: string,
  studentId: string,
): Promise<StudentStatusResult> {
  const result = await changeStudentStatus(
    actorUserId,
    studentId,
    "ACTIVE",
    ["PENDING"],
    AUDIT_ACTIONS.studentActivated,
  );
  if (result.ok) {
    await createAdminNotification({
      type: "activity",
      title: "Student account activated",
      message: `Student ${studentId} was activated.`,
      entityType: "student",
      entityId: studentId,
    });
  }
  return result;
}

export async function reactivateStudent(
  actorUserId: string,
  studentId: string,
): Promise<StudentStatusResult> {
  return changeStudentStatus(
    actorUserId,
    studentId,
    "ACTIVE",
    ["SUSPENDED", "INACTIVE"],
    AUDIT_ACTIONS.studentReactivated,
  );
}

export async function suspendStudent(
  actorUserId: string,
  studentId: string,
): Promise<StudentStatusResult> {
  return changeStudentStatus(
    actorUserId,
    studentId,
    "SUSPENDED",
    ["ACTIVE", "INACTIVE"],
    AUDIT_ACTIONS.studentSuspended,
  );
}

export async function deactivateStudent(
  actorUserId: string,
  studentId: string,
): Promise<StudentStatusResult> {
  return changeStudentStatus(
    actorUserId,
    studentId,
    "INACTIVE",
    ["PENDING", "ACTIVE", "SUSPENDED"],
    AUDIT_ACTIONS.studentDeactivated,
  );
}

const WHATSAPP_PATTERN = /^\+?[0-9][0-9\s-]{6,19}$/;

function normalizeWhatsApp(value: unknown): string | null | "invalid" {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return null;
  if (!WHATSAPP_PATTERN.test(raw)) return "invalid";
  return raw;
}

export async function updateStudentAccount(
  actorUserId: string,
  studentId: string,
  input: {
    fullName: string;
    email: string;
    username?: string;
    whatsapp?: string;
    preferredLanguage?: string;
  },
): Promise<UpdateStudentResult> {
  if (!(await isActiveAdmin(actorUserId))) {
    return { ok: false, error: "unauthorized" };
  }

  let target: TargetUserRow | undefined;
  try {
    target = await getStudentTarget(studentId);
  } catch {
    return { ok: false, error: "unexpected" };
  }
  if (!target) {
    return { ok: false, error: "notFound" };
  }

  const fieldErrors: StudentFieldErrors = {};
  const rawFullName = String(input?.fullName ?? "").trim();
  const rawEmail = String(input?.email ?? "").trim();
  const rawUsername = String(input?.username ?? "").trim();

  if (!rawFullName) fieldErrors.fullName = "required";
  else if (!fullNameSchema.safeParse(rawFullName).success) fieldErrors.fullName = "invalid";

  if (!rawEmail) fieldErrors.email = "required";
  else if (!emailSchema.safeParse(rawEmail).success) fieldErrors.email = "invalid";

  let username: string | null = null;
  if (rawUsername) {
    const parsed = usernameSchema.safeParse(rawUsername);
    if (!parsed.success) fieldErrors.username = "invalid";
    else username = normalizeUsername(parsed.data);
  }

  const whatsapp = normalizeWhatsApp(input?.whatsapp);
  if (whatsapp === "invalid") fieldErrors.whatsapp = "invalid";

  const allowedLanguages = ["es", "fr", "ar"] as const;
  const rawLanguage = String(input?.preferredLanguage ?? "es");
  const preferredLanguage = allowedLanguages.includes(rawLanguage as (typeof allowedLanguages)[number])
    ? (rawLanguage as (typeof allowedLanguages)[number])
    : null;
  if (!preferredLanguage) {
    return { ok: false, error: "validation", fieldErrors };
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: "validation", fieldErrors };
  }

  const fullName = fullNameSchema.parse(rawFullName);
  const email = emailSchema.parse(rawEmail);

  try {
    if (await emailTaken(email, studentId)) {
      return { ok: false, error: "validation", fieldErrors: { email: "taken" } };
    }
    if (username && (await usernameTaken(username, studentId))) {
      return { ok: false, error: "validation", fieldErrors: { username: "taken" } };
    }
  } catch {
    return { ok: false, error: "unexpected" };
  }

  const emailChanged = email.toLowerCase() !== target.email.toLowerCase();
  const fullNameChanged = fullName !== target.full_name;

  if (emailChanged) {
    if (!isSupabaseAdminConfigured()) {
      return { ok: false, error: "unexpected" };
    }
    const synced = await updateSupabaseStudentEmail(target.id, email);
    if (!synced) {
      return { ok: false, error: "unexpected" };
    }
  }

  try {
    const now = new Date().toISOString();
    const { error } = await getServiceClient()
      .from("student_profiles")
      .update({
        full_name: fullName,
        email,
        username,
        whatsapp,
        preferred_language: preferredLanguage,
        updated_at: now,
      })
      .eq("id", studentId)
      .eq("role", "student");
    throwIfError(error, "Failed to update student account");

    // Email changes invalidate every other session, mirroring password
    // changes; the student can sign in again with the new address.
    if (emailChanged) {
      await revokeUserSessions(studentId);
    }

    await writeAuditLog(actorUserId, AUDIT_ACTIONS.studentUpdated, "user", studentId, {
      emailChanged,
      fullNameChanged,
    });
  } catch {
    return { ok: false, error: "unexpected" };
  }

  return { ok: true };
}

export type DeleteStudentResult =
  | { ok: true }
  | { ok: false; error: "unauthorized" | "notFound" | "unexpected" };

export async function deleteStudentAccount(
  actorUserId: string,
  studentId: string,
): Promise<DeleteStudentResult> {
  if (!(await isActiveAdmin(actorUserId))) {
    return { ok: false, error: "unauthorized" };
  }

  let target: TargetUserRow | undefined;
  try {
    target = await getStudentTarget(studentId);
  } catch {
    return { ok: false, error: "unexpected" };
  }
  if (!target) {
    return { ok: false, error: "notFound" };
  }

  if (!isSupabaseAdminConfigured()) {
    return { ok: false, error: "unexpected" };
  }

  // Deleting the Supabase Auth user cascades to student_profiles and all
  // student-owned rows (sessions, progress and attempts).
  const removed = await deleteSupabaseStudent(target.id);
  if (!removed) {
    return { ok: false, error: "unexpected" };
  }

  await writeAuditLog(actorUserId, AUDIT_ACTIONS.studentDeleted, "user", studentId, {
    email: target.email,
  });

  return { ok: true };
}

export async function resetStudentPassword(
  actorUserId: string,
  studentId: string,
): Promise<ResetStudentPasswordResult> {
  if (!(await isActiveAdmin(actorUserId))) {
    return { ok: false, error: "unauthorized" };
  }

  let target: TargetUserRow | undefined;
  try {
    target = await getStudentTarget(studentId);
  } catch {
    return { ok: false, error: "unexpected" };
  }
  if (!target) {
    return { ok: false, error: "notFound" };
  }

  if (!isSupabaseAdminConfigured()) {
    return { ok: false, error: "unexpected" };
  }

  const tempPassword = generateTemporaryPassword();
  const now = new Date().toISOString();

  const updated = await updateSupabaseStudentPassword(target.id, tempPassword);
  if (!updated) {
    return { ok: false, error: "unexpected" };
  }

  try {
    const { error } = await getServiceClient()
      .from("student_profiles")
      .update({
        must_change_password: true,
        password_changed_at: now,
        updated_at: now,
      })
      .eq("id", studentId);
    throwIfError(error, "Failed to update password metadata");

    await revokeUserSessions(studentId);
    await writeAuditLog(actorUserId, AUDIT_ACTIONS.studentPasswordReset, "user", studentId);

    return { ok: true, tempPassword };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}
