import { NextResponse } from "next/server";

import { getVideoQuestions } from "@/lib/data/video-lessons";

export async function GET(
  _request: Request,
  context: { params: Promise<{ videoId: string }> },
) {
  const { videoId } = await context.params;
  const questions = await getVideoQuestions(videoId);

  if (questions === null) {
    return NextResponse.json({ ok: false, error: "notFound" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, questions });
}
