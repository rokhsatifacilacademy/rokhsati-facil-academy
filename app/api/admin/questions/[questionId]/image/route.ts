import { randomUUID } from "node:crypto";

import { getActiveAdmin } from "@/lib/auth/guards";
import { isSafeRecordId } from "@/lib/data/academy";
import {
  commitQuestionImage,
  getAdminQuestion,
  removeQuestionImage,
} from "@/lib/data/questions";
import {
  apiError,
  apiOk,
  isSameOriginRequest,
  isUploadedFile,
  parseContentLength,
  sanitizeOriginalFilename,
} from "@/lib/http/api";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import {
  deleteStorageObjects,
  LESSON_THUMBNAIL_MAX_BYTES,
  uploadStorageObject,
  validateLessonImageFile,
  verifyStorageObject,
} from "@/lib/supabase/storage";

export const maxDuration = 60;

const MULTIPART_OVERHEAD_BYTES = 256 * 1024;

/** POST /api/admin/questions/{questionId}/image — admin-only question image upload. */
export async function POST(request: Request, context: { params: Promise<{ questionId: string }> }) {
  let uploadedPath: string | null = null;

  try {
    const admin = await getActiveAdmin();
    if (!admin) return apiError(401, "unauthorized");
    if (!isSameOriginRequest(request)) return apiError(403, "forbidden");

    const { questionId } = await context.params;
    if (!isSafeRecordId(questionId)) return apiError(404, "notFound");
    const question = await getAdminQuestion(questionId);
    if (!question) return apiError(404, "notFound");
    if (!isSupabaseAdminConfigured()) return apiError(503, "storageUnavailable");

    const contentLength = parseContentLength(request);
    if (
      contentLength !== null &&
      contentLength > LESSON_THUMBNAIL_MAX_BYTES + MULTIPART_OVERHEAD_BYTES
    ) {
      return apiError(413, "tooLarge");
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return apiError(400, "invalidUpload");
    }

    const file = form.get("file");
    if (!isUploadedFile(file)) return apiError(400, "empty");
    if (file.size <= 0) return apiError(400, "empty");
    if (file.size > LESSON_THUMBNAIL_MAX_BYTES) return apiError(413, "tooLarge");

    const originalName = sanitizeOriginalFilename(file.name);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return apiError(400, "invalidUpload");
    }

    const validation = validateLessonImageFile({
      filename: originalName,
      declaredMimeType: file.type ?? "",
      bytes,
      sizeBytes: file.size,
      maxBytes: LESSON_THUMBNAIL_MAX_BYTES,
    });
    if (!validation.ok) {
      if (validation.error === "tooLarge") return apiError(413, "tooLarge");
      if (validation.error === "empty") return apiError(400, "empty");
      return apiError(415, "unsupportedType");
    }

    const storagePath = `question-images/${randomUUID()}.${validation.extension}`;
    const uploaded = await uploadStorageObject({
      path: storagePath,
      bytes,
      contentType: validation.mimeType,
    });
    if (!uploaded.ok) {
      return uploaded.error === "notConfigured"
        ? apiError(503, "storageUnavailable")
        : apiError(502, "uploadFailed");
    }
    uploadedPath = storagePath;

    const verified = await verifyStorageObject(storagePath);
    if (!verified.exists) {
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;
      return apiError(502, "verificationFailed");
    }

    const committed = await commitQuestionImage(questionId, { storagePath });
    if (!committed.ok) {
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;
      if (committed.error === "unauthorized") return apiError(401, "unauthorized");
      if (committed.error === "notFound") return apiError(404, "notFound");
      return apiError(500, "commitFailed");
    }
    uploadedPath = null;

    if (committed.previousPath && committed.previousPath !== storagePath) {
      await deleteStorageObjects([committed.previousPath]).catch(() => undefined);
    }

    return apiOk({
      image: {
        path: storagePath,
        url: `/api/questions/${encodeURIComponent(questionId)}/image`,
      },
    });
  } catch {
    if (uploadedPath) {
      await deleteStorageObjects([uploadedPath]).catch(() => undefined);
    }
    return apiError(500, "unexpected");
  }
}

/** DELETE /api/admin/questions/{questionId}/image — removes the stored image. */
export async function DELETE(request: Request, context: { params: Promise<{ questionId: string }> }) {
  try {
    const admin = await getActiveAdmin();
    if (!admin) return apiError(401, "unauthorized");
    if (!isSameOriginRequest(request)) return apiError(403, "forbidden");
    const { questionId } = await context.params;
    if (!isSafeRecordId(questionId)) return apiError(404, "notFound");
    const removed = await removeQuestionImage(questionId);
    if (!removed.ok) {
      if (removed.error === "unauthorized") return apiError(401, "unauthorized");
      if (removed.error === "notFound") return apiError(404, "notFound");
      if (removed.error === "storageError") return apiError(503, "storageUnavailable");
      return apiError(500, "unexpected");
    }
    return apiOk({ removed: true });
  } catch {
    return apiError(500, "unexpected");
  }
}
