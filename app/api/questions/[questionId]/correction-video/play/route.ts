import { NextResponse } from "next/server";

import { getCorrectionVideoPlayback } from "@/lib/data/video-lessons";

export async function GET(
  _request: Request,
  context: { params: Promise<{ questionId: string }> },
) {
  const { questionId } = await context.params;
  const decision = await getCorrectionVideoPlayback(questionId);

  if (!decision.allowed) {
    const status =
      decision.reason === "locked"
        ? 403
        : 404;
    return NextResponse.json({ ok: false, error: decision.reason }, { status });
  }

  return NextResponse.redirect(decision.signedUrl, { status: 302 });
}
