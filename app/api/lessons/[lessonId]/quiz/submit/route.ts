import { NextResponse } from "next/server";

import { getServiceClient, isUuid } from "@/lib/supabase/data";

export async function POST(
  request: Request,
  context: { params: Promise<{ lessonId: string }> },
) {
  const { lessonId } = await context.params;
  if (!isUuid(lessonId)) {
    return NextResponse.json({ ok: false, error: "notFound" }, { status: 404 });
  }

  let body: { answers?: Record<string, string> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalidBody" }, { status: 400 });
  }

  const answers = body?.answers && typeof body.answers === "object" ? body.answers : {};
  const client = getServiceClient();

  const { data: questionRows, error: questionError } = await client
    .from("questions")
    .select("id, prompt, explanation_darija, explanation_spanish, correction_video_path, position")
    .eq("lesson_id", lessonId)
    .eq("is_published", true)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (questionError) {
    return NextResponse.json({ ok: false, error: "unexpected" }, { status: 500 });
  }

  const questions = (questionRows ?? []) as Array<{
    id: string;
    prompt: string;
    explanation_darija: string;
    explanation_spanish: string;
    correction_video_path: string | null;
    position: number;
  }>;

  if (questions.length === 0) {
    return NextResponse.json({ ok: false, error: "notFound" }, { status: 404 });
  }

  const questionIds = questions.map((q) => q.id);
  const { data: optionRows, error: optionError } = await client
    .from("question_options")
    .select("id, question_id, text, is_correct, sort_order")
    .in("question_id", questionIds)
    .order("sort_order", { ascending: true });

  if (optionError) {
    return NextResponse.json({ ok: false, error: "unexpected" }, { status: 500 });
  }

  const optionsByQuestion = new Map<
    string,
    Array<{ id: string; text: string; isCorrect: boolean }>
  >();
  const correctByQuestion = new Map<string, { id: string; text: string }>();

  for (const row of (optionRows ?? []) as Array<{
    id: string;
    question_id: string;
    text: string;
    is_correct: boolean;
    sort_order: number;
  }>) {
    const list = optionsByQuestion.get(row.question_id) ?? [];
    list.push({ id: row.id, text: row.text, isCorrect: row.is_correct === true });
    optionsByQuestion.set(row.question_id, list);
    if (row.is_correct === true && !correctByQuestion.has(row.question_id)) {
      correctByQuestion.set(row.question_id, { id: row.id, text: row.text });
    }
  }

  let score = 0;
  const gradedAnswers = questions.map((question) => {
    const selectedId = typeof answers[question.id] === "string" ? answers[question.id] : "";
    const options = optionsByQuestion.get(question.id) ?? [];
    const selectedOption = options.find((o) => o.id === selectedId);
    const correctOption = correctByQuestion.get(question.id);
    const isCorrect = selectedOption?.isCorrect === true;
    if (isCorrect) score += 1;

    return {
      questionId: question.id,
      questionText: question.prompt,
      selectedAnswerId: selectedId,
      selectedAnswerText: selectedOption?.text ?? "",
      correctAnswerId: correctOption?.id ?? "",
      correctAnswerText: correctOption?.text ?? "",
      isCorrect,
      explanation: question.explanation_darija || question.explanation_spanish || "",
      correctionVideoUrl: question.correction_video_path
        ? question.correction_video_path.startsWith("http")
          ? question.correction_video_path
          : `/api/questions/${encodeURIComponent(question.id)}/correction-video/play`
        : null,
    };
  });

  const totalQuestions = gradedAnswers.length;
  const percent = totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0;
  const passed = percent >= 70;

  return NextResponse.json({
    ok: true,
    attemptId: `lesson-${lessonId}-${Date.now()}`,
    score,
    totalQuestions,
    percent,
    passed,
    answers: gradedAnswers,
  });
}
