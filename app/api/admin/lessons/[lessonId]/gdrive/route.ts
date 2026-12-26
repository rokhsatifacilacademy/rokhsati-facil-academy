import { getActiveAdmin } from "@/lib/auth/guards";
import { getLessonAuthorizationRecord, isSafeRecordId } from "@/lib/data/academy";
import {
  extractGoogleDriveFileId,
  fetchGoogleDriveVideoDurationSeconds,
  toGoogleDriveStoragePath,
} from "@/lib/gdrive";
import { apiError, apiOk, isSameOriginRequest } from "@/lib/http/api";
import { getServiceClient } from "@/lib/supabase/data";

/**
 * POST /api/admin/lessons/{lessonId}/gdrive
 *
 * Admin-only endpoint to attach a Google Drive video link to a lesson.
 * Stores `gdrive:<fileId>` in `video_storage_path` with `video_upload_status = 'ready'`.
 */
export async function POST(request: Request, context: { params: Promise<{ lessonId: string }> }) {
  try {
    const admin = await getActiveAdmin();
    if (!admin) {
      return apiError(401, "unauthorized");
    }

    if (!isSameOriginRequest(request)) {
      return apiError(403, "forbidden");
    }

    const { lessonId } = await context.params;
    if (!isSafeRecordId(lessonId)) {
      return apiError(400, "invalidLesson");
    }

    const lesson = await getLessonAuthorizationRecord(lessonId);
    if (!lesson) {
      return apiError(404, "notFound");
    }

    const body = (await request.json().catch(() => null)) as { url?: string } | null;
    const fileId = body?.url ? extractGoogleDriveFileId(body.url) : null;
    if (!fileId) {
      return apiError(400, "invalidGoogleDriveUrl");
    }

    const storagePath = toGoogleDriveStoragePath(fileId);
    const durationSeconds = await fetchGoogleDriveVideoDurationSeconds(fileId);
    const supabase = getServiceClient();
    const { error } = await supabase
      .from("lessons")
      .update({
        video_storage_path: storagePath,
        video_upload_status: "ready",
        video_mime_type: null,
        video_size_bytes: null,
        video_original_name: "Google Drive Video",
        ...(durationSeconds !== null ? { duration_seconds: durationSeconds } : {}),
      })
      .eq("id", lessonId);

    if (error) {
      return apiError(500, "databaseError");
    }

    return apiOk({ videoStoragePath: storagePath, durationSeconds });
  } catch {
    return apiError(500, "serverError");
  }
}
