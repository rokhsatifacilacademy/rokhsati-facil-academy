import { apiError, apiOk, isSameOriginRequest } from "@/lib/http/api";
import { isSafeRecordId } from "@/lib/data/academy";
import { updateQuestionCorrectionVideoGdriveAction } from "@/app/actions/admin-content";

export const maxDuration = 15;

/**
 * POST /api/admin/questions/{questionId}/correction-video/gdrive
 * Admin-only: set or clear a Google Drive correction video URL for a question.
 */
export async function POST(request: Request, context: { params: Promise<{ questionId: string }> }) {
  try {
    const { questionId } = await context.params;
    if (!isSafeRecordId(questionId)) {
      return apiError(404, "notFound");
    }
    if (!isSameOriginRequest(request)) {
      return apiError(403, "forbidden");
    }

    let body: { gdriveUrl?: string | null };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return apiError(400, "invalidBody");
    }

    const gdriveUrl = typeof body?.gdriveUrl === "string" ? body.gdriveUrl.trim() || null : null;

    const result = await updateQuestionCorrectionVideoGdriveAction(questionId, gdriveUrl);
    if (!result.ok) {
      if (result.error === "unauthorized") return apiError(401, "unauthorized");
      if (result.error === "notFound") return apiError(404, "notFound");
      if (result.error === "validation") return apiError(400, "validation");
      return apiError(500, "unexpected");
    }

    return apiOk({ ok: true });
  } catch {
    return apiError(500, "unexpected");
  }
}

/**
 * DELETE /api/admin/questions/{questionId}/correction-video/gdrive
 * Admin-only: clear the Google Drive correction video URL for a question.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ questionId: string }> },
) {
  try {
    const { questionId } = await context.params;
    if (!isSafeRecordId(questionId)) {
      return apiError(404, "notFound");
    }

    const result = await updateQuestionCorrectionVideoGdriveAction(questionId, null);
    if (!result.ok) {
      if (result.error === "unauthorized") return apiError(401, "unauthorized");
      if (result.error === "notFound") return apiError(404, "notFound");
      return apiError(500, "unexpected");
    }

    return apiOk({ ok: true });
  } catch {
    return apiError(500, "unexpected");
  }
}
