import { getActiveAdmin } from "@/lib/auth/guards";
import { reorderVideos } from "@/lib/data/video-lessons";
import { apiError, apiOk, isSameOriginRequest, isSafeRecordId } from "@/lib/http/api";

/**
 * POST /api/admin/lessons/{lessonId}/videos/reorder
 * Reorder videos within a lesson (admin only).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ lessonId: string }> },
) {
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

    let body: { orderedVideoIds: string[] };
    try {
      body = (await request.json().catch(() => null)) as any;
    } catch {
      return apiError(400, "invalidBody");
    }

    const { orderedVideoIds } = body;
    if (!Array.isArray(orderedVideoIds) || orderedVideoIds.some((id) => !isSafeRecordId(id))) {
      return apiError(400, "invalidVideoIds");
    }

    const result = await reorderVideos(lessonId, orderedVideoIds);
    if (!result.ok) {
      if (result.error === "unauthorized") {
        return apiError(401, "unauthorized");
      }
      if (result.error === "notFound") {
        return apiError(404, "notFound");
      }
      if (result.error === "validation") {
        return apiError(400, "validation");
      }
      return apiError(500, "unexpected");
    }

    return apiOk({ ok: true });
  } catch {
    return apiError(500, "unexpected");
  }
}
