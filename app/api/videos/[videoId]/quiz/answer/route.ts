import { NextResponse } from "next/server";

import { getServiceClient, isUuid, throwIfError } from "@/lib/supabase/data";

/**
 * POST /api/videos/{videoId}/quiz/answer
 *
 * Server-side validation of a single quiz answer. The browser never receives
 * `question_options.is_correct`: this route is the only place that compares the
 * selected option against the server-trusted answer key and reveals the result
 * after the student has submitted their choice.
 *
 * No attempt or answer is persisted here; persistence happens once at final
 * quiz submission (`/api/videos/{videoId}/quiz/submit`).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ videoId: string }> },
) {
  const { videoId } = await context.params;
  if (!isUuid(videoId)) {
    return NextResponse.json({ ok: false, error: "notFound" }, { status: 404 });
  }

  let body: { questionId?: unknown; selectedAnswerId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalidBody" }, { status: 400 });
  }

  const questionId = typeof body?.questionId === "string" ? body.questionId : null;
  const selectedAnswerId = typeof body?.selectedAnswerId === "string" ? body.selectedAnswerId : null;
  if (!isUuid(questionId) || !isUuid(selectedAnswerId)) {
    return NextResponse.json({ ok: false, error: "validation" }, { status: 400 });
  }

  const client = getServiceClient();
  const { data: questionRow, error: questionError } = await client
    .from("questions")
    .select(
      "id, prompt, explanation_darija, explanation_spanish, correction_video_path, video_id",
    )
    .eq("id", questionId)
    .eq("video_id", videoId)
    .eq("is_published", true)
    .maybeSingle();
  throwIfError(questionError, "Failed to load question");
  if (!questionRow) {
    return NextResponse.json({ ok: false, error: "notFound" }, { status: 404 });
  }

  const question = questionRow as {
    id: string;
    prompt: string;
    explanation_darija: string;
    explanation_spanish: string;
    correction_video_path: string | null;
    video_id: string;
  };

  const { data: optionRows, error: optionError } = await client
    .from("question_options")
    .select("id, text, is_correct")
    .eq("question_id", questionId);
  throwIfError(optionError, "Failed to load options");

  const options = (optionRows ?? []) as Array<{ id: string; text: string; is_correct: boolean }>;
  const selectedOption = options.find((option) => option.id === selectedAnswerId);
  if (!selectedOption) {
    return NextResponse.json({ ok: false, error: "validation" }, { status: 400 });
  }

  const correctOption = options.find((option) => option.is_correct === true);
  const isCorrect = selectedOption.is_correct === true;

  return NextResponse.json({
    ok: true,
    isCorrect,
    questionId: question.id,
    questionText: question.prompt,
    selectedAnswerId: selectedOption.id,
    selectedAnswerText: selectedOption.text,
    correctAnswerId: correctOption?.id ?? "",
    correctAnswerText: correctOption?.text ?? "",
    explanation: question.explanation_darija || question.explanation_spanish || "",
    correctionVideoUrl: question.correction_video_path
      ? `/api/questions/${encodeURIComponent(question.id)}/correction-video/play`
      : null,
  });
}
