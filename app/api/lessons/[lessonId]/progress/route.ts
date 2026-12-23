import { updateLessonProgress } from "@/lib/data/academy";
import { apiError, apiOk, isSameOriginRequest, parseContentLength } from "@/lib/http/api";

const MAX_BODY_BYTES = 4096;

/**
 * POST /api/lessons/{lessonId}/progress
 *
 * Student identity is derived exclusively from the verified server session,
 * so one student can never write another student's progress. The target
 * lesson must be published; progress is ignored for guests/admins.
 */
export async function POST(request: Request, context: { params: Promise<{ lessonId: string }> }) {
  try {
    if (!isSameOriginRequest(request)) {
      return apiError(403, "forbidden");
    }

    const contentLength = parseContentLength(request);
    if (contentLength !== null && contentLength > MAX_BODY_BYTES) {
      return apiError(413, "tooLarge");
    }

    const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.includes("application/json")) {
      return apiError(415, "unsupportedMediaType");
    }

    const { lessonId } = await context.params;
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return apiError(400, "invalidRequest");
    }

    if (typeof body !== "object" || body === null) {
      return apiError(400, "invalidRequest");
    }

    const raw = body as Record<string, unknown>;
    const watchedSeconds = typeof raw.watchedSeconds === "number" ? raw.watchedSeconds : 0;
    const completed = raw.completed === true;

    const result = await updateLessonProgress(lessonId, { watchedSeconds, completed });
    if (!result.ok) {
      if (result.error === "unauthorized") {
        return apiError(401, "unauthorized");
      }
      if (result.error === "notFound") {
        return apiError(404, "notFound");
      }
      return apiError(500, "unexpected");
    }

    return apiOk({ progress: result.progress });
  } catch {
    return apiError(500, "unexpected");
  }
}
