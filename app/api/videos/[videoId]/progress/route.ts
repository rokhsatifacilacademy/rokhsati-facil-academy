import { NextResponse } from "next/server";

import { updateVideoProgress } from "@/lib/data/video-lessons";

export async function POST(
  request: Request,
  context: { params: Promise<{ videoId: string }> },
) {
  const { videoId } = await context.params;

  let body: {
    watchedSeconds?: unknown;
    lastPosition?: unknown;
    completed?: unknown;
    durationSeconds?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalidBody" }, { status: 400 });
  }

  const watchedSeconds = Number(body?.watchedSeconds ?? 0);
  const lastPosition = Number(body?.lastPosition ?? watchedSeconds);
  const completed = body?.completed === true;
  const durationSeconds =
    body?.durationSeconds !== undefined && body?.durationSeconds !== null
      ? Number(body.durationSeconds)
      : undefined;

  const result = await updateVideoProgress(videoId, {
    watchedSeconds: Number.isFinite(watchedSeconds) ? watchedSeconds : 0,
    lastPosition: Number.isFinite(lastPosition) ? lastPosition : 0,
    completed,
    durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : undefined,
  });

  if (!result.ok) {
    const status = result.error === "unauthorized" ? 401 : result.error === "notFound" ? 404 : 500;
    return NextResponse.json({ ok: false, error: result.error }, { status });
  }

  return NextResponse.json({ ok: true, progress: result.progress });
}
