import { randomUUID } from "node:crypto";

import { getActiveAdmin } from "@/lib/auth/guards";
import { commitCourseThumbnail, isSafeRecordId, removeCourseThumbnail } from "@/lib/data/academy";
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

/** POST /api/admin/courses/{courseId}/thumbnail — admin-only image upload. */
export async function POST(request: Request, context: { params: Promise<{ courseId: string }> }) {
  let uploadedPath: string | null = null;

  try {
    const admin = await getActiveAdmin();
    if (!admin) return apiError(401, "unauthorized");
    if (!isSameOriginRequest(request)) return apiError(403, "forbidden");

    const { courseId } = await context.params;
    if (!isSafeRecordId(courseId)) return apiError(404, "notFound");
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

    const storagePath = `course-thumbnails/${courseId}/${randomUUID()}.${validation.extension}`;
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

    const committed = await commitCourseThumbnail(courseId, { storagePath });
    if (!committed.ok) {
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;
      if (committed.error === "unauthorized") return apiError(401, "unauthorized");
      if (committed.error === "notFound") return apiError(404, "notFound");
      return apiError(500, "commitFailed");
    }
    uploadedPath = null;

    let cleanupWarning = false;
    if (committed.previousPath && committed.previousPath !== storagePath) {
      const removed = await deleteStorageObjects([committed.previousPath]).catch(() => ({
        ok: false as const,
        error: "removeFailed",
      }));
      cleanupWarning = !removed.ok;
    }

    return apiOk({
      thumbnail: {
        originalName,
        mimeType: validation.mimeType,
        sizeBytes: validation.sizeBytes,
      },
      cleanupWarning,
    });
  } catch {
    if (uploadedPath) {
      await deleteStorageObjects([uploadedPath]).catch(() => undefined);
    }
    return apiError(500, "unexpected");
  }
}

/** DELETE /api/admin/courses/{courseId}/thumbnail — removes the custom image. */
export async function DELETE(request: Request, context: { params: Promise<{ courseId: string }> }) {
  try {
    const admin = await getActiveAdmin();
    if (!admin) return apiError(401, "unauthorized");
    if (!isSameOriginRequest(request)) return apiError(403, "forbidden");
    const { courseId } = await context.params;
    if (!isSafeRecordId(courseId)) return apiError(404, "notFound");
    const removed = await removeCourseThumbnail(courseId);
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
