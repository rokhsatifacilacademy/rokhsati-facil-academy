import { NextResponse } from "next/server";

import { authorizeVideoPlayback } from "@/lib/data/video-lessons";

export async function GET(
  _request: Request,
  context: { params: Promise<{ videoId: string }> },
) {
  const { videoId } = await context.params;
  const decision = await authorizeVideoPlayback(videoId);

  if (!decision.allowed) {
    const status =
      decision.reason === "locked"
        ? 403
        : decision.reason === "notFound" || decision.reason === "unpublished"
          ? 404
          : 404;
    return NextResponse.json({ ok: false, error: decision.reason }, { status });
  }

  return NextResponse.redirect(decision.signedUrl, { status: 302 });
}
