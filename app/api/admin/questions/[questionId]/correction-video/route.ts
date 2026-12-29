import { randomUUID } from "node:crypto";

import { getActiveAdmin } from "@/lib/auth/guards";
import { commitQuestionCorrectionVideo } from "@/lib/data/questions";
import { apiError, apiOk, isSameOriginRequest, isUploadedFile, parseContentLength } from "@/lib/http/api";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import {
  deleteStorageObjects,
  getLessonVideoMaxBytes,
  uploadStorageObject,
  validateLessonVideoFile,
  verifyStorageObject,
} from "@/lib/supabase/storage";

export const maxDuration = 60;

/** Extra multipart envelope allowance on top of the file limit. */
const MULTIPART_OVERHEAD_BYTES = 512 * 1024;

/**
 * POST /api/admin/questions/{questionId}/correction-video
 *
 * Admin-only upload of an optional correction video for a question. The file
 * is validated (extension + declared MIME + real container bytes + size),
 * uploaded to the private bucket, verified, then committed to
 * `questions.correction_video_path`. Any previous correction video object is
 * removed only after the new one is committed.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ questionId: string }> },
) {
  let uploadedPath: string | null = null;

  try {
    const admin = await getActiveAdmin();
    if (!admin) {
      return apiError(401, "unauthorized");
    }

    if (!isSameOriginRequest(request)) {
      return apiError(403, "forbidden");
    }

    const { questionId } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      questionId,
    )) {
      return apiError(404, "notFound");
    }

    if (!isSupabaseAdminConfigured()) {
      return apiError(503, "storageUnavailable");
    }

    // Reuse the lesson video byte limit for correction videos.
    const { getLessonVideoMaxBytes } = await import("@/lib/supabase/storage");
    const maxBytes = getLessonVideoMaxBytes();
    const contentLength = parseContentLength(request);
    if (contentLength !== null && contentLength > maxBytes + MULTIPART_OVERHEAD_BYTES) {
      return apiError(413, "tooLarge");
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return apiError(413, "tooLarge");
    }

    const file = form.get("file");
    if (!isUploadedFile(file)) {
      return apiError(400, "empty");
    }
    if (file.size <= 0) {
      return apiError(400, "empty");
    }
    if (file.size > maxBytes) {
      return apiError(413, "tooLarge");
    }

    const originalName = file.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 200);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return apiError(400, "invalidUpload");
    }

    const { validateLessonVideoFile } = await import("@/lib/supabase/storage");
    const validation = validateLessonVideoFile({
      filename: originalName,
      declaredMimeType: file.type ?? "",
      bytes,
      sizeBytes: file.size,
      maxBytes,
    });

    if (!validation.ok) {
      if (validation.error === "tooLarge") return apiError(413, "tooLarge");
      if (validation.error === "empty") return apiError(400, "empty");
      return apiError(415, "unsupportedType");
    }

    const storagePath = `question-corrections/${questionId}/${randomUUID()}.${validation.extension}`;
    const uploaded = await uploadStorageObject({
      path: storagePath,
      bytes,
      contentType: validation.mimeType,
    });

    if (!uploaded.ok) {
      if (uploaded.error === "notConfigured") return apiError(503, "storageUnavailable");
      return apiError(502, "uploadFailed");
    }

    uploadedPath = storagePath;

    const verified = await verifyStorageObject(storagePath);
    if (!verified.exists) {
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;
      return apiError(502, "verificationFailed");
    }

    const committed = await commitQuestionCorrectionVideo(questionId, { storagePath });

    if (!committed.ok) {
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;
      if (committed.error === "unauthorized") return apiError(401, "unauthorized");
      if (committed.error === "notFound") return apiError(404, "notFound");
      return apiError(500, "commitFailed");
    }

    uploadedPath = null;

    const previousPath = committed.previousPath ?? null;
    if (previousPath && previousPath !== storagePath) {
      await deleteStorageObjects([previousPath]).catch(() => undefined);
    }

    return apiOk({
      correctionVideo: {
        storagePath,
        mimeType: validation.mimeType,
        sizeBytes: validation.sizeBytes,
      },
      replaced: Boolean(previousPath),
    });
  } catch {
    if (uploadedPath) {
      await deleteStorageObjects([uploadedPath]).catch(() => undefined);
    }
    return apiError(500, "unexpected");
  }
}
