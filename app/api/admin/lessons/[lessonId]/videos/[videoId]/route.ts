import { getActiveAdmin } from "@/lib/auth/guards";
import {
  deleteVideo,
  getVideoDetail,
  updateVideo,
  type VideoInput,
} from "@/lib/data/video-lessons";
import {
  apiError,
  apiOk,
  isSameOriginRequest,
  isSafeRecordId,
} from "@/lib/http/api";

/**
 * GET /api/admin/lessons/{lessonId}/videos/{videoId}
 * Get a single video's details (admin only).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ lessonId: string; videoId: string }> },
) {
  try {
    const admin = await getActiveAdmin();
    if (!admin) {
      return apiError(401, "unauthorized");
    }

    if (!isSameOriginRequest(request)) {
      return apiError(403, "forbidden");
    }

    const { lessonId, videoId } = await context.params;
    if (!isSafeRecordId(lessonId) || !isSafeRecordId(videoId)) {
      return apiError(400, "invalidIds");
    }

    const video = await getVideoDetail(videoId);
    if (!video || video.lessonId !== lessonId) {
      return apiError(404, "notFound");
    }

    return apiOk({ video });
  } catch {
    return apiError(500, "unexpected");
  }
}

/**
 * PATCH /api/admin/lessons/{lessonId}/videos/{videoId}
 * Update a video's metadata (admin only).
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ lessonId: string; videoId: string }> },
) {
  try {
    const admin = await getActiveAdmin();
    if (!admin) {
      return apiError(401, "unauthorized");
    }

    if (!isSameOriginRequest(request)) {
      return apiError(403, "forbidden");
    }

    const { lessonId, videoId } = await context.params;
    if (!isSafeRecordId(lessonId) || !isSafeRecordId(videoId)) {
      return apiError(400, "invalidIds");
    }

    const existing = await getVideoDetail(videoId);
    if (!existing || existing.lessonId !== lessonId) {
      return apiError(404, "notFound");
    }

    let body: {
      title?: string;
      description?: string;
      position?: number;
      isActive?: boolean;
      passingScore?: number;
    };
    try {
      body = (await request.json().catch(() => null)) as any;
    } catch {
      return apiError(400, "invalidBody");
    }

    const input: VideoInput = {
      title: typeof body?.title === "string" ? body.title.trim() : existing.title,
      description:
        typeof body?.description === "string" ? body.description.trim() : existing.description ?? "",
      videoStoragePath: existing.videoStoragePath,
      videoMimeType: existing.videoMimeType,
      durationSeconds: existing.durationSeconds,
      position:
        typeof body?.position === "number" && body.position >= 0 ? body.position : existing.position,
      isActive: body?.isActive ?? existing.isActive,
      passingScore:
        typeof body?.passingScore === "number" && body.passingScore >= 0 && body.passingScore <= 100
          ? body.passingScore
          : existing.passingScore,
    };

    const result = await updateVideo(videoId, input);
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

    return apiOk({ video: existing });
  } catch {
    return apiError(500, "unexpected");
  }
}

/**
 * DELETE /api/admin/lessons/{lessonId}/videos/{videoId}
 * Delete a video part (admin only).
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ lessonId: string; videoId: string }> },
) {
  try {
    const admin = await getActiveAdmin();
    if (!admin) {
      return apiError(401, "unauthorized");
    }

    const { lessonId, videoId } = await context.params;
    if (!isSafeRecordId(lessonId) || !isSafeRecordId(videoId)) {
      return apiError(400, "invalidIds");
    }

    const existing = await getVideoDetail(videoId);
    if (!existing || existing.lessonId !== lessonId) {
      return apiError(404, "notFound");
    }

    const result = await deleteVideo(videoId);
    if (!result.ok) {
      if (result.error === "unauthorized") {
        return apiError(401, "unauthorized");
      }
      if (result.error === "notFound") {
        return apiError(404, "notFound");
      }
      return apiError(500, "unexpected");
    }

    return apiOk({ videoId });
  } catch {
    return apiError(500, "unexpected");
  }
}
