import { getActiveAdmin } from "@/lib/auth/guards";
import { getServiceClient, isSafeRecordId, throwIfError } from "@/lib/supabase/data";
import { apiError, apiOk } from "@/lib/http/api";
import { createSignedAudioReviewUrl } from "@/lib/supabase/storage";

/**
 * GET /api/audio-reviews/{reviewId}/play
 *
 * Issues a short-lived signed URL for a published audio review. Unpublished
 * reviews require an active administrator session. Non-existent or
 * unpublished reviews for anonymous visitors return 404 to avoid leaking
 * publication state.
 * Reading cookies() (via getActiveAdmin) opts this handler out of the
 * static route handler cache, so a fresh signed URL is issued per request.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ reviewId: string }> },
): Promise<Response> {
  const { reviewId } = await context.params;
  if (!isSafeRecordId(reviewId)) {
    return apiError(404, "notFound");
  }

  const client = getServiceClient();
  const { data, error } = await client
    .from("audio_reviews")
    .select("id, audio_storage_path, is_published")
    .eq("id", reviewId)
    .maybeSingle();
  throwIfError(error, "Failed to load audio review");

  const row = data as { id: string; audio_storage_path: string; is_published: boolean } | null;
  if (!row) {
    return apiError(404, "notFound");
  }

  if (!row.is_published) {
    const admin = await getActiveAdmin();
    if (!admin) {
      return apiError(404, "notFound");
    }
  }

  const signed = await createSignedAudioReviewUrl(row.audio_storage_path);
  if (!signed.ok) {
    return apiError(502, "storageUnavailable");
  }

  return apiOk({ signedUrl: signed.signedUrl, expiresInSeconds: signed.expiresInSeconds });
}
