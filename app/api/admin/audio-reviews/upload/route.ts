import { randomUUID } from "node:crypto";

import { getActiveAdmin } from "@/lib/auth/guards";
import { apiError, apiOk, isSameOriginRequest, isUploadedFile, parseContentLength, sanitizeOriginalFilename } from "@/lib/http/api";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import {
  deleteStorageObjects,
  getAudioReviewMaxBytes,
  uploadAudioReviewObject,
  validateAudioReviewFile,
  verifyAudioReviewObject,
} from "@/lib/supabase/storage";

export const maxDuration = 60;

/** Extra multipart envelope allowance on top of the file limit. */
const MULTIPART_OVERHEAD_BYTES = 512 * 1024;

/**
 * POST /api/admin/audio-reviews/upload
 *
 * Admin-only multipart upload. The file is received by this server route
 * (never sent from the browser to Supabase), validated by extension + declared
 * MIME + real container bytes + size, uploaded to the private `academy-audio`
 * bucket, verified remotely, and only then is the path returned. The database
 * row is committed separately by `createAudioReviewAction`.
 */
export async function POST(request: Request): Promise<Response> {
  let uploadedPath: string | null = null;

  try {
    const admin = await getActiveAdmin();
    if (!admin) {
      return apiError(401, "unauthorized");
    }

    if (!isSameOriginRequest(request)) {
      return apiError(403, "forbidden");
    }

    if (!isSupabaseAdminConfigured()) {
      return apiError(503, "storageUnavailable");
    }

    const maxBytes = getAudioReviewMaxBytes();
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

    const originalName = sanitizeOriginalFilename(file.name);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return apiError(400, "invalidUpload");
    }

    const validation = validateAudioReviewFile({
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

    const id = randomUUID();
    const storagePath = `audio-reviews/${id}/${randomUUID()}.${validation.extension}`;
    const uploaded = await uploadAudioReviewObject({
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

    const verified = await verifyAudioReviewObject(storagePath);
    if (!verified.exists) {
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;
      return apiError(502, "verificationFailed");
    }

    return apiOk({
      id,
      path: storagePath,
      mimeType: validation.mimeType,
      sizeBytes: validation.sizeBytes,
      originalName,
    });
  } catch {
    if (uploadedPath) {
      await deleteStorageObjects([uploadedPath]).catch(() => undefined);
    }
    return apiError(500, "unexpected");
  }
}
