import "server-only";

import { getServiceClient, isUuid, throwIfError, toIsoRequired } from "@/lib/supabase/data";

export const AUDIT_ACTIONS = {
  studentCreated: "student.created",
  studentActivated: "student.activated",
  studentSuspended: "student.suspended",
  studentReactivated: "student.reactivated",
  studentPasswordReset: "student.password_reset",
  studentPasswordChanged: "student.password_changed",
  roleChanged: "role.changed",
  userSuspended: "user.suspended",
  userReactivated: "user.reactivated",
  courseCreated: "course.created",
  courseUpdated: "course.updated",
  courseDeleted: "course.deleted",
  courseThumbnailUpdated: "course.thumbnail_updated",
  lessonCreated: "lesson.created",
  lessonDuplicated: "lesson.duplicated",
  lessonUpdated: "lesson.updated",
  lessonDeleted: "lesson.deleted",
  lessonPublished: "lesson.published",
  lessonUnpublished: "lesson.unpublished",
  lessonAccessChanged: "lesson.access_changed",
  lessonVideoUploaded: "lesson.video_uploaded",
  lessonVideoReplaced: "lesson.video_replaced",
  lessonVideoRemoved: "lesson.video_removed",
  lessonThumbnailUpdated: "lesson.thumbnail_updated",
  lessonReordered: "lesson.reordered",
  studentUpdated: "student.updated",
  studentDeactivated: "student.deactivated",
  studentDeleted: "student.deleted",
  unitCreated: "unit.created",
  unitUpdated: "unit.updated",
  unitDeleted: "unit.deleted",
  unitReordered: "unit.reordered",
  courseReordered: "course.reordered",
  vocabularyCreated: "vocabulary.created",
  vocabularyUpdated: "vocabulary.updated",
  vocabularyDeleted: "vocabulary.deleted",
  vocabularyImported: "vocabulary.imported",
  vocabularyAssigned: "vocabulary.assigned",
  questionCreated: "question.created",
  questionUpdated: "question.updated",
  questionDeleted: "question.deleted",
  questionImported: "question.imported",
  questionReordered: "question.reordered",
  questionImageUpdated: "question.image_updated",
  quizCreated: "quiz.created",
  quizUpdated: "quiz.updated",
  quizDeleted: "quiz.deleted",
  quizQuestionsUpdated: "quiz.questions_updated",
  quizPublished: "quiz.published",
  quizUnpublished: "quiz.unpublished",
  simulationCreated: "simulation.created",
  simulationUpdated: "simulation.updated",
  simulationDeleted: "simulation.deleted",
  simulationQuestionsUpdated: "simulation.questions_updated",
  simulationPublished: "simulation.published",
  simulationUnpublished: "simulation.unpublished",
  simulationAvailabilityChanged: "simulation.availability_changed",
  settingsUpdated: "settings.updated",
  contentUpdated: "content.updated",
  videoCreated: "video.created",
  videoUpdated: "video.updated",
  videoDeleted: "video.deleted",
  videoReordered: "video.reordered",
  questionCorrectionVideoUpdated: "question.correction_video_updated",
  notificationRead: "notification.read",
  notificationDeleted: "notification.deleted",
  adminProfileUpdated: "admin_profile.updated",
  audioReviewCreated: "audio_review.created",
  audioReviewUpdated: "audio_review.updated",
  audioReviewDeleted: "audio_review.deleted",
  audioReviewPublished: "audio_review.published",
  audioReviewUnpublished: "audio_review.unpublished",
  audioReviewReordered: "audio_review.reordered",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export type AuditLogEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorName: string | null;
  targetName: string | null;
  targetEmail: string | null;
  createdAt: string;
};

/**
 * Appends an audit record. Metadata must never contain passwords, temporary
 * passwords, session tokens or other secrets. Best-effort: audit failures must
 * not break the primary operation.
 */
export async function writeAuditLog(
  actorUserId: string | null,
  action: AuditAction,
  entityType: string,
  entityId: string | null,
  metadata?: Record<string, string | number | boolean | null>,
): Promise<void> {
  try {
    const { error } = await getServiceClient()
      .from("audit_logs")
      .insert({
        actor_user_id: actorUserId && isUuid(actorUserId) ? actorUserId : null,
        action,
        entity_type: entityType,
        entity_id: entityId,
        metadata: metadata ?? null,
      });
    if (error) {
      // Swallow: audit logging is auxiliary.
    }
  } catch {
    // Notifications/audit logging must never break the primary mutation.
  }
}

export async function listRecentAuditLogs(limit = 12): Promise<AuditLogEntry[]> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 100);
  const client = getServiceClient();

  const { data, error } = await client
    .from("audit_logs")
    .select("id, actor_user_id, action, entity_type, entity_id, created_at")
    .order("created_at", { ascending: false })
    .limit(safeLimit);
  throwIfError(error, "Failed to load audit logs");

  const rows = (data ?? []) as Array<{
    id: string;
    actor_user_id: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    created_at: string;
  }>;

  const profileIds = Array.from(
    new Set(
      rows.flatMap((row) => [
        ...(row.actor_user_id && isUuid(row.actor_user_id) ? [row.actor_user_id] : []),
        ...(row.entity_id && isUuid(row.entity_id) ? [row.entity_id] : []),
      ]),
    ),
  );

  const profiles = new Map<string, { full_name: string; email: string }>();
  if (profileIds.length > 0) {
    const { data: profileRows, error: profileError } = await client
      .from("student_profiles")
      .select("id, full_name, email")
      .in("id", profileIds);
    throwIfError(profileError, "Failed to load audit profiles");
    for (const profile of (profileRows ?? []) as Array<{
      id: string;
      full_name: string;
      email: string;
    }>) {
      profiles.set(profile.id, { full_name: profile.full_name, email: profile.email });
    }
  }

  return rows.map((row) => {
    const actor = row.actor_user_id ? profiles.get(row.actor_user_id) : undefined;
    const target = row.entity_id ? profiles.get(row.entity_id) : undefined;
    return {
      id: row.id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      actorName: actor?.full_name ?? null,
      targetName: target?.full_name ?? null,
      targetEmail: target?.email ?? null,
      createdAt: toIsoRequired(row.created_at),
    };
  });
}
