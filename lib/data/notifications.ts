import "server-only";

import { getActiveAdmin } from "@/lib/auth/guards";
import { getServiceClient, isUuid, throwIfError, toIsoRequired } from "@/lib/supabase/data";

export type AdminNotificationType = "registration" | "pending" | "activity" | "system" | "exam";

export type AdminNotification = {
  id: string;
  type: AdminNotificationType;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
};

const NOTIFICATION_TYPES: AdminNotificationType[] = [
  "registration",
  "pending",
  "activity",
  "system",
  "exam",
];

function trimText(value: unknown, max: number) {
  return typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, max)
    : "";
}

/**
 * Records an in-app notification for administrators. Best-effort: a failure
 * here must never roll back or block the business mutation that triggered it.
 */
export async function createAdminNotification(input: {
  type: AdminNotificationType;
  title: string;
  message?: string;
  entityType?: string;
  entityId?: string;
}): Promise<void> {
  try {
    if (!NOTIFICATION_TYPES.includes(input.type)) {
      return;
    }

    const title = trimText(input.title, 160);
    if (!title) {
      return;
    }

    const { error } = await getServiceClient()
      .from("admin_notifications")
      .insert({
        type: input.type,
        title,
        message: trimText(input.message, 500),
        entity_type: input.entityType ? trimText(input.entityType, 60) : null,
        entity_id: input.entityId && input.entityId.length <= 80 ? input.entityId : null,
        is_read: false,
      });
    if (error) {
      // Notifications are auxiliary and must never break the primary operation.
    }
  } catch {
    // Notifications are auxiliary and must never break the primary operation.
  }
}

type NotificationRow = {
  id: string;
  type: AdminNotificationType;
  title: string;
  message: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
};

function mapRow(row: NotificationRow): AdminNotification {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    entityType: row.entity_type,
    entityId: row.entity_id,
    isRead: row.is_read === true,
    createdAt: toIsoRequired(row.created_at),
  };
}

async function requireAdmin() {
  const admin = await getActiveAdmin();
  if (!admin) {
    throw new Error("Unauthorized");
  }
  return admin;
}

export async function listAdminNotifications(limit = 150): Promise<AdminNotification[]> {
  await requireAdmin();
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 300);
  const { data, error } = await getServiceClient()
    .from("admin_notifications")
    .select("id, type, title, message, entity_type, entity_id, is_read, created_at")
    .order("created_at", { ascending: false })
    .limit(safeLimit);
  throwIfError(error, "Failed to load notifications");

  return ((data ?? []) as NotificationRow[]).map(mapRow);
}

export async function getUnreadNotificationCount(): Promise<number> {
  await requireAdmin();
  const { count, error } = await getServiceClient()
    .from("admin_notifications")
    .select("id", { count: "exact", head: true })
    .eq("is_read", false);
  throwIfError(error, "Failed to count notifications");
  return Number(count ?? 0);
}

/** Async helper for layouts that already verified the admin session. */
export async function readUnreadNotificationCount(): Promise<number> {
  try {
    const { count, error } = await getServiceClient()
      .from("admin_notifications")
      .select("id", { count: "exact", head: true })
      .eq("is_read", false);
    if (error) return 0;
    return Number(count ?? 0);
  } catch {
    return 0;
  }
}

export type NotificationMutationResult =
  | { ok: true }
  | { ok: false, error: "unauthorized" | "notFound" | "unexpected" };

export async function setNotificationRead(
  notificationId: string,
  isRead: boolean,
): Promise<NotificationMutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(notificationId)) {
    return { ok: false, error: "notFound" };
  }

  try {
    const { data, error } = await getServiceClient()
      .from("admin_notifications")
      .update({ is_read: isRead })
      .eq("id", notificationId)
      .select("id");
    if (error) {
      return { ok: false, error: "unexpected" };
    }
    if (!data || data.length === 0) {
      return { ok: false, error: "notFound" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function markAllNotificationsRead(): Promise<NotificationMutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  try {
    const { error } = await getServiceClient()
      .from("admin_notifications")
      .update({ is_read: true })
      .eq("is_read", false);
    if (error) {
      return { ok: false, error: "unexpected" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function deleteNotification(
  notificationId: string,
): Promise<NotificationMutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(notificationId)) {
    return { ok: false, error: "notFound" };
  }

  try {
    const { data, error } = await getServiceClient()
      .from("admin_notifications")
      .delete()
      .eq("id", notificationId)
      .select("id");
    if (error) {
      return { ok: false, error: "unexpected" };
    }
    if (!data || data.length === 0) {
      return { ok: false, error: "notFound" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}
