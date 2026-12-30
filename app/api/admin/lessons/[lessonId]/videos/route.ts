import { randomUUID } from "node:crypto";

import { getActiveAdmin } from "@/lib/auth/guards";
import {
  createVideo,
  deleteVideo,
  getVideoDetail,
  listAdminVideos,
  reorderVideos,
  type VideoInput,
} from "@/lib/data/video-lessons";
import {
  apiError,
  apiOk,
  isSameOriginRequest,
  isSafeRecordId,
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

const MULTIPART_OVERHEAD_BYTES = 512 * 1024;

/**
 * GET /api/admin/lessons/{lessonId}/videos
 * List all videos for a lesson (admin only).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ lessonId: string }> },
) {
  try {
    const admin = await getActiveAdmin();
    if (!admin) {
      return apiError(401, "unauthorized");
    }

    const { lessonId } = await context.params;
    if (!isSafeRecordId(lessonId)) {
      return apiError(400, "invalidLesson");
    }

    const videos = await listAdminVideos();
    const lessonVideos = videos.filter((v) => v.lessonId === lessonId);

    return apiOk({ videos });
  } catch {
    return apiError(500, "unexpected");
  }
}

/**
 * POST /api/admin/lessons/{lessonId}/videos
 * Upload a new video part for a lesson (admin only).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ lessonId: string }> },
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

    const { lessonId } = await context.params;
    if (!isSafeRecordId(lessonId)) {
      return apiError(400, "invalidLesson");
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

    const title = (form.get("title") as string) || file.name;
    const description = (form.get("description") as string) || "";
    const position = Number.parseInt(form.get("position") as string) || 0;
    const isActive = form.get("is_active") !== "false";

    const originalName = sanitizeOriginalFilename(file.name);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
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

    const storagePath = `lesson-videos/${lessonId}/${randomUUID()}.${validation.extension}`;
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

    const verified = await verifyStorageObject(storagePath);
    if (!verified.exists) {
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;
      return apiError(502, "verificationFailed");
    }

    const result = await createVideo(lessonId, {
      title,
      description,
      videoStoragePath: storagePath,
      videoMimeType: validation.mimeType,
      durationSeconds: null,
      position,
      isActive,
      passingScore: 70,
    });

    if (!result.ok) {
      await deleteStorageObjects([storagePath]).catch(() => undefined);
      uploadedPath = null;

      if (result.error === "unauthorized") {
        return apiError(401, "unauthorized");
      }
      if (result.error === "notFound") {
        return apiError(404, "notFound");
      }
      return apiError(500, "commitFailed");
    }

    uploadedPath = null;

    return apiOk({
      video: {
        id: result.id,
        lessonId,
        title,
        description,
        videoStoragePath: storagePath,
        videoMimeType: validation.mimeType,
        sizeBytes: validation.sizeBytes,
      },
    });
  } catch {
    if (uploadedPath) {
      await deleteStorageObjects([uploadedPath]).catch(() => undefined);
    }
    return apiError(500, "unexpected");
  }
}

function isUploadedFile(file: unknown): file is File {
  return file instanceof File;
}
