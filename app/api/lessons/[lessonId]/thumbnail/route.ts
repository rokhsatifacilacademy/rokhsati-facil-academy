import { NextResponse } from "next/server";

import { authorizeLessonThumbnail } from "@/lib/data/academy";
import { apiError } from "@/lib/http/api";
import { getCachedSignedImageUrl } from "@/lib/redis";
import { createSignedStorageUrl } from "@/lib/supabase/storage";

/**
 * GET /api/lessons/{lessonId}/thumbnail
 *
 * Published lessons (including locked ones) expose their thumbnail as public
 * metadata. Draft lessons are admin-only. The response is a redirect to a
 * short-lived signed URL; the private storage path never appears in listings.
 */
async function handleThumbnail(context: { params: Promise<{ lessonId: string }> }) {
  try {
    const { lessonId } = await context.params;
    const decision = await authorizeLessonThumbnail(lessonId);

    if (!decision.allowed) {
      return apiError(404, "notFound");
    }

    const signed = await getCachedSignedImageUrl(decision.storagePath, () =>
      createSignedStorageUrl(decision.storagePath),
    );
    if (!signed.ok) {
      return apiError(503, "storageUnavailable");
    }

    const response = NextResponse.redirect(signed.signedUrl, 307);
    response.headers.set("Cache-Control", "private, max-age=60");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  } catch {
    return apiError(500, "unexpected");
  }
}

export async function GET(_request: Request, context: { params: Promise<{ lessonId: string }> }) {
  return handleThumbnail(context);
}

export async function HEAD(_request: Request, context: { params: Promise<{ lessonId: string }> }) {
  return handleThumbnail(context);
}
