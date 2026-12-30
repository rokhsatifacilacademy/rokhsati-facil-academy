import { getActiveAdmin, getActiveStudent } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import {
  getServiceClient,
  throwIfError,
} from "@/lib/supabase/data";
import {
  getVideoDetail,
  getVideoProgress,
} from "@/lib/data/video-lessons";
import { apiError, apiOk, isSameOriginRequest, isSafeRecordId } from "@/lib/http/api";
import { createSignedStorageUrl } from "@/lib/supabase/storage";

/**
 * GET /api/lessons/{lessonId}/videos/{videoId}/play
 * Get a signed URL for video playback (student/admin).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ lessonId: string; videoId: string }> },
) {
  try {
    const { lessonId, videoId } = await context.params;
    if (!isSafeRecordId(lessonId) || !isSafeRecordId(videoId)) {
      return apiError(400, "invalidIds");
    }

    if (!isSameOriginRequest(request)) {
      return apiError(403, "forbidden");
    }

    const user = await getCurrentUser();
    const viewerRole: "guest" | "student" | "admin" = !user
      ? "guest"
      : user.role === "ADMIN"
      ? "admin"
      : "student";

    const video = await getVideoDetail(videoId);
    if (!video || video.lessonId !== lessonId || !video.videoStoragePath) {
      return apiError(404, "notFound");
    }

    // Check lesson publication
    const client = getServiceClient();
    const { data: lessonRow, error: lessonError } = await client
      .from("lessons")
      .select("id, course_id, is_published")
      .eq("id", lessonId)
      .maybeSingle();
    throwIfError(lessonError, "Failed to load lesson");
    if (!lessonRow) {
      return apiError(404, "notFound");
    }

    const { data: courseRow, error: courseError } = await client
      .from("courses")
      .select("is_published")
      .eq("id", lessonRow.course_id)
      .maybeSingle();
    throwIfError(courseError, "Failed to load course");
    if (!courseRow) {
      return apiError(404, "notFound");
    }

    const isPublished = lessonRow.is_published === true && courseRow.is_published === true;
    if (!isPublished && viewerRole !== "admin") {
      return apiError(403, "unpublished");
    }

    const signed = await createSignedStorageUrl(video.videoStoragePath);
    if (!signed.ok) {
      return apiError(502, "videoUnavailable");
    }

    // Get student progress if signed in
    let progress = null;
    if (student) {
      const progress = await getVideoProgress(videoId);
      if (progress) {
        progress = progress;
      }
    }

    return apiOk({
      video: {
        id: video.id,
        title: video.title,
        description: video.description,
        durationSeconds: video.durationSeconds,
        position: video.position,
        passingScore: video.passingScore,
      },
      signedUrl: signed.signedUrl,
      progress,
    });
  } catch {
    return apiError(500, "unexpected");
  }
}

function throwIfError(error: any, context: string) {
  if (error) {
    console.error(`${context}:`, error.message || error);
    throw error;
  }
}
