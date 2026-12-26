import { NextResponse } from "next/server";

import { authorizeUnitThumbnail } from "@/lib/data/academy";
import { apiError } from "@/lib/http/api";
import { getCachedSignedImageUrl } from "@/lib/redis";
import { createSignedStorageUrl } from "@/lib/supabase/storage";

/**
 * GET /api/units/{unitId}/thumbnail
 *
 * Published units expose their thumbnail as public metadata. Draft units are
 * admin-only. The response is a redirect to a short-lived signed URL; the
 * private storage path never appears in listings.
 */
async function handleThumbnail(context: { params: Promise<{ unitId: string }> }) {
  try {
    const { unitId } = await context.params;
    const decision = await authorizeUnitThumbnail(unitId);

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

export async function GET(_request: Request, context: { params: Promise<{ unitId: string }> }) {
  return handleThumbnail(context);
}

export async function HEAD(_request: Request, context: { params: Promise<{ unitId: string }> }) {
  return handleThumbnail(context);
}
