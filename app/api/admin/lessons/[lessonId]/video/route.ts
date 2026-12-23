import { randomUUID } from "node:crypto";

import { getActiveAdmin } from "@/lib/auth/guards";
import {
  commitLessonVideo,
  getLessonAuthorizationRecord,
  isSafeRecordId,
} from "@/lib/data/academy";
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
  getLessonVideoMaxBytes,
  uploadStorageObject,
  validateLessonVideoFile,
  verifyStorageObject,
} from "@/lib/supabase/storage";

export const maxDuration = 60;

/** Extra multipart envelope allowance on top of the file limit. */
const MULTIPART_OVERHEAD_BYTES = 512 * 1024;

/**
 * POST /api/admin/lessons/{lessonId}/video
 *
 * Admin-only multipart upload. The file is received by this server route
 * (never sent from the browser to Supabase), validated by extension + declared
 * MIME + real container bytes + size, uploaded to the private bucket, verified
 * remotely, committed to the DB, and only then is any previous object removed.
 */
export async function POST(request: Request, context: { params: Promise<{ lessonId: string }> }) {
  let uploadedPath: string | null = null;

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
      return apiError(404, "notFound");
    }

    const record = await getLessonAuthorizationRecord(lessonId);
    if (!record) {
      return apiError(404, "notFound");
    }

    if (!isSupabaseAdminConfigured()) {
      return apiError(503, "storageUnavailable");
    }

    const maxBytes = getLessonVideoMaxBytes();
    const contentLength = parseContentLength(request);
    if (contentLength !== null && contentLength > maxBytes + MULTIPART_OVERHEAD_BYTES) {
      return apiError(413, "tooLarge");
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      // The multipart body was too large for the server to parse.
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

    const originalName = sanitizeOriginalFilename(file.name);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      // The upload was interrupted or the multipart stream was malformed.
      return apiError(400, "invalidUpload");
    }

    const validation = validateLessonVideoFile({
      filename: originalName,
      declaredMimeType: file.type ?? "",
      bytes,
      sizeBytes: file.size,
      maxBytes,
    });

    if (!validation.ok) {
      if (validation.error === "tooLarge") {
        return apiError(413, "tooLarge");
      }
      if (validation.error === "empty") {
        return apiError(400, "empty");
      }
      return apiError(415, "unsupportedType");
    }

    if (!isSafeRecordId(record.courseId)) {
      return apiError(404, "notFound");
    }

    const storagePath = `${record.courseId}/${lessonId}/${randomUUID()}.${validation.extension}`;
    const uploaded = await uploadStorageObject({
      path: storagePath,
      bytes,
      contentType: validation.mimeType,
    });

    if (!uploaded.ok) {
      if (uploaded.error === "notConfigured") {
        return apiError(503, "storageUnavailable");
      }
      return apiError(502, "uploadFailed");
    }

    uploadedPath = storagePath;

    // Verify the object really exists in private Storage before publishing it
    // in the database as the lesson's ready video.
    const verified = await verifyStorageObject(storagePath);
    if (!verified.exists) {
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;
      return apiError(502, "verificationFailed");
    }

    const committed = await commitLessonVideo(lessonId, {
      storagePath,
      mimeType: validation.mimeType,
      sizeBytes: validation.sizeBytes,
      originalName,
    });

    if (!committed.ok) {
      // DB persistence failed after upload: remove the orphaned new object.
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;

      if (committed.error === "unauthorized") {
        return apiError(401, "unauthorized");
      }
      if (committed.error === "notFound") {
        return apiError(404, "notFound");
      }
      return apiError(500, "commitFailed");
    }

    uploadedPath = null;

    // The DB now points at the new object. Remove the previous one; failure
    // here leaves an orphaned old object but never breaks playback.
    let cleanupWarning = false;
    let replaced = false;
    if (committed.previousPath && committed.previousPath !== storagePath) {
      replaced = true;
      const removed = await deleteStorageObjects([committed.previousPath]).catch(() => ({
        ok: false as const,
        error: "removeFailed",
      }));
      cleanupWarning = !removed.ok;
    }

    return apiOk({
      video: {
        status: "ready",
        originalName,
        mimeType: validation.mimeType,
        sizeBytes: validation.sizeBytes,
      },
      replaced,
      cleanupWarning,
    });
  } catch {
    // Best-effort cleanup if something unexpected failed mid-upload.
    if (uploadedPath) {
      await deleteStorageObjects([uploadedPath]).catch(() => undefined);
    }
    return apiError(500, "unexpected");
  }
}
