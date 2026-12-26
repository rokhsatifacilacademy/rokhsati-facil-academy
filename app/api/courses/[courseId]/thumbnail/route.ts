import { NextResponse } from "next/server";

import { getCourseThumbnailAuthorization } from "@/lib/data/academy";
import { apiError } from "@/lib/http/api";
import { createSignedStorageUrl } from "@/lib/supabase/storage";

/**
 * GET /api/courses/{courseId}/thumbnail
 *
 * Published course thumbnails resolve to a short-lived signed URL; drafts are
 * admin-only. Storage paths never appear in public payloads.
 */
export async function GET(_request: Request, context: { params: Promise<{ courseId: string }> }) {
  try {
    const { courseId } = await context.params;
    const decision = await getCourseThumbnailAuthorization(courseId);
    if (!decision.allowed) return apiError(404, "notFound");

    const signed = await createSignedStorageUrl(decision.storagePath);
    if (!signed.ok) return apiError(503, "storageUnavailable");

    const response = NextResponse.redirect(signed.signedUrl, 307);
    response.headers.set("Cache-Control", "public, max-age=300");
    return response;
  } catch {
    return apiError(500, "unexpected");
  }
}
