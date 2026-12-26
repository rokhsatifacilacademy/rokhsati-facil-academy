import { NextResponse } from "next/server";

import { getQuestionImageAuthorization } from "@/lib/data/questions";
import { apiError } from "@/lib/http/api";
import { createSignedStorageUrl } from "@/lib/supabase/storage";

/** GET /api/questions/{questionId}/image — signed redirect for question images. */
export async function GET(_request: Request, context: { params: Promise<{ questionId: string }> }) {
  try {
    const { questionId } = await context.params;
    const decision = await getQuestionImageAuthorization(questionId);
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
