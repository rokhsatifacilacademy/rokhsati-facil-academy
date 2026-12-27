import { NextResponse } from "next/server";

import { submitVideoQuiz } from "@/lib/data/video-lessons";

export async function POST(
  request: Request,
  context: { params: Promise<{ videoId: string }> },
) {
  const { videoId } = await context.params;

  let body: { answers?: Record<string, string>; attemptId?: string | null };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalidBody" }, { status: 400 });
  }

  const result = await submitVideoQuiz(videoId, {
    answers: body?.answers && typeof body.answers === "object" ? body.answers : {},
    attemptId: typeof body?.attemptId === "string" ? body.attemptId : null,
  });

  if (!result.ok) {
    const status =
      result.error === "unauthorized"
        ? 401
        : result.error === "notFound"
          ? 404
          : result.error === "incomplete"
            ? 400
            : 500;
    return NextResponse.json({ ok: false, error: result.error }, { status });
  }

  return NextResponse.json(result);
}
