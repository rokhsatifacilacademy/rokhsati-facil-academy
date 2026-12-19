import "server-only";

import { getActiveAdmin } from "@/lib/auth/guards";
import { revokeUserSessions } from "@/lib/auth/session";
import type { UserStatus } from "@/lib/auth/session";
import { AUDIT_ACTIONS, writeAuditLog } from "@/lib/data/audit";
import {
  getServiceClient,
  isUuid,
  mapRoleFromDb,
  mapRoleToDb,
  mapStatusFromDb,
  throwIfError,
  toIso,
  toIsoRequired,
} from "@/lib/supabase/data";

export type AdminUserRoleItem = {
  id: string;
  fullName: string;
  email: string;
  username: string | null;
  role: "ADMIN" | "STUDENT";
  status: UserStatus;
  createdAt: string;
  lastLoginAt: string | null;
};

export type RoleMutationResult =
  | { ok: true; role: "ADMIN" | "STUDENT" }
  | { ok: false; error: "unauthorized" | "notFound" | "invalidState" | "unexpected" };

export type StatusMutationResult =
  | { ok: true; status: "ACTIVE" | "SUSPENDED" }
  | { ok: false; error: "unauthorized" | "notFound" | "invalidState" | "unexpected" };

type UserRow = {
  id: string;
  role: "ADMIN" | "STUDENT";
  status: UserStatus;
  session_version: number;
  activated_at: string | null;
};

async function getUserRow(userId: string): Promise<UserRow | undefined> {
  if (!isUuid(userId)) return undefined;
  const { data, error } = await getServiceClient()
    .from("student_profiles")
    .select("id, role, status, session_version, activated_at")
    .eq("id", userId)
    .maybeSingle();
  throwIfError(error, "Failed to load account");
  if (!data) return undefined;
  const row = data as {
    id: string;
    role: string;
    status: string;
    session_version: number;
    activated_at: string | null;
  };
  return {
    id: row.id,
    role: mapRoleFromDb(row.role),
    status: mapStatusFromDb(row.status),
    session_version: Number(row.session_version ?? 0),
    activated_at: row.activated_at,
  };
}

async function countActiveAdmins(): Promise<number> {
  const { count, error } = await getServiceClient()
    .from("student_profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin")
    .eq("status", "active");
  throwIfError(error, "Failed to count active administrators");
  return Number(count ?? 0);
}

/** Server-only list used by the admin role manager. */
export async function listUserRoles(): Promise<AdminUserRoleItem[]> {
  const admin = await getActiveAdmin();
  if (!admin) {
    throw new Error("Unauthorized");
  }

  const { data, error } = await getServiceClient()
    .from("student_profiles")
    .select("id, full_name, email, username, role, status, created_at, last_login_at")
    .order("created_at", { ascending: false })
    .limit(500);
  throwIfError(error, "Failed to load accounts");

  const rows = (data ?? []) as Array<{
    id: string;
    full_name: string;
    email: string;
    username: string | null;
    role: string;
    status: string;
    created_at: string;
    last_login_at: string | null;
  }>;

  return rows
    .map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      username: row.username,
      role: mapRoleFromDb(row.role),
      status: mapStatusFromDb(row.status),
      createdAt: toIsoRequired(row.created_at),
      lastLoginAt: toIso(row.last_login_at),
    }))
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === "ADMIN" ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

/**
 * Changes an account role. The actor is always resolved from the verified
 * server session; the browser supplies only the target id and desired role.
 */
export async function setUserRole(
  targetUserId: string,
  nextRole: "ADMIN" | "STUDENT",
): Promise<RoleMutationResult> {
  const actor = await getActiveAdmin();
  if (!actor) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(targetUserId) || (nextRole !== "ADMIN" && nextRole !== "STUDENT")) {
    return { ok: false, error: "notFound" };
  }

  let target: UserRow | undefined;
  try {
    target = await getUserRow(targetUserId);
  } catch {
    return { ok: false, error: "unexpected" };
  }
  if (!target) {
    return { ok: false, error: "notFound" };
  }

  if (target.role === nextRole) {
    return { ok: true, role: nextRole };
  }

  // Never allow an administrator to demote themselves: this prevents an
  // accidental lockout and keeps the acting admin's session valid.
  if (target.id === actor.id) {
    return { ok: false, error: "invalidState" };
  }

  if (target.role === "ADMIN" && nextRole === "STUDENT") {
    try {
      if ((await countActiveAdmins()) <= 1) {
        return { ok: false, error: "invalidState" };
      }
    } catch {
      return { ok: false, error: "unexpected" };
    }
  }

  try {
    const { error } = await getServiceClient()
      .from("student_profiles")
      .update({ role: mapRoleToDb(nextRole), updated_at: new Date().toISOString() })
      .eq("id", targetUserId);
    throwIfError(error, "Failed to update role");
    await writeAuditLog(actor.id, AUDIT_ACTIONS.roleChanged, "user", targetUserId, {
      role: nextRole === "ADMIN" ? "admin" : "student",
    });
  } catch {
    return { ok: false, error: "unexpected" };
  }

  return { ok: true, role: nextRole };
}

/** Suspends or reactivates any non-self account (student or admin). */
export async function setUserAccountStatus(
  targetUserId: string,
  nextStatus: "ACTIVE" | "SUSPENDED",
): Promise<StatusMutationResult> {
  const actor = await getActiveAdmin();
  if (!actor) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(targetUserId) || (nextStatus !== "ACTIVE" && nextStatus !== "SUSPENDED")) {
    return { ok: false, error: "notFound" };
  }

  let target: UserRow | undefined;
  try {
    target = await getUserRow(targetUserId);
  } catch {
    return { ok: false, error: "unexpected" };
  }
  if (!target) {
    return { ok: false, error: "notFound" };
  }

  if (target.id === actor.id) {
    return { ok: false, error: "invalidState" };
  }

  if (target.status === nextStatus) {
    return { ok: true, status: nextStatus };
  }

  if (nextStatus === "ACTIVE" && target.status === "PENDING") {
    // Pending students must go through the student activation flow so they
    // receive the expected first-login state.
    return { ok: false, error: "invalidState" };
  }

  if (nextStatus === "SUSPENDED" && target.role === "ADMIN" && target.status === "ACTIVE") {
    try {
      if ((await countActiveAdmins()) <= 1) {
        return { ok: false, error: "invalidState" };
      }
    } catch {
      return { ok: false, error: "unexpected" };
    }
  }

  const now = new Date().toISOString();

  try {
    const update =
      nextStatus === "ACTIVE"
        ? {
            status: "active",
            activated_at: target.activated_at ?? now,
            updated_at: now,
          }
        : { status: "suspended", updated_at: now };

    const { error } = await getServiceClient()
      .from("student_profiles")
      .update(update)
      .eq("id", targetUserId);
    throwIfError(error, "Failed to update account status");

    if (nextStatus === "SUSPENDED") {
      await revokeUserSessions(targetUserId);
    }

    await writeAuditLog(
      actor.id,
      nextStatus === "ACTIVE" ? AUDIT_ACTIONS.userReactivated : AUDIT_ACTIONS.userSuspended,
      "user",
      targetUserId,
      { status: nextStatus },
    );
  } catch {
    return { ok: false, error: "unexpected" };
  }

  return { ok: true, status: nextStatus };
}
