import { NextResponse } from "next/server";

import { authorizeLessonPlayback } from "@/lib/data/academy";
import { apiError } from "@/lib/http/api";
import { createSignedStorageUrl } from "@/lib/supabase/storage";

/**
 * GET /api/lessons/{lessonId}/play
 *
 * Trusted playback gate:
 *  - unpublished lesson/course: deny (admin preview allowed)
 *  - admin: allow
 *  - FREE lesson: allow guests, students and admins
 *  - LOCKED lesson: students and admins only
 *  - otherwise: deny with a locked error
 *
 * Only after this check does the server mint a short-lived signed URL for the
 * private Storage object. No storage path or permanent URL is ever returned.
 */
async function handlePlay(context: { params: Promise<{ lessonId: string }> }) {
  try {
    const { lessonId } = await context.params;
    const decision = await authorizeLessonPlayback(lessonId);

    if (!decision.allowed) {
      if (decision.reason === "locked") {
        return apiError(403, "locked");
      }

      return apiError(404, "notFound");
    }

    const { record } = decision;
    if (!record.videoStoragePath) {
      return apiError(404, "notFound");
    }

    const signed = await createSignedStorageUrl(record.videoStoragePath);
    if (!signed.ok) {
      // Generic outage response: never expose Storage internals or credentials.
      return apiError(503, "storageUnavailable");
    }

    // 307 keeps the GET method and redirects the video element to the
    // short-lived signed Storage URL, which supports HTTP Range delivery.
    const response = NextResponse.redirect(signed.signedUrl, 307);
    response.headers.set("Cache-Control", "no-store, max-age=0");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  } catch {
    return apiError(500, "unexpected");
  }
}

export async function GET(_request: Request, context: { params: Promise<{ lessonId: string }> }) {
  return handlePlay(context);
}

export async function HEAD(_request: Request, context: { params: Promise<{ lessonId: string }> }) {
  return handlePlay(context);
}
