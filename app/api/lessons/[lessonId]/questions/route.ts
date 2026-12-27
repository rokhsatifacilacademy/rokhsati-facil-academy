import { NextResponse } from "next/server";

import { getServiceClient, isUuid } from "@/lib/supabase/data";

export async function GET(
  _request: Request,
  context: { params: Promise<{ lessonId: string }> },
) {
  const { lessonId } = await context.params;
  if (!isUuid(lessonId)) {
    return NextResponse.json({ ok: false, error: "notFound" }, { status: 404 });
  }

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
    return NextResponse.json({ ok: true, questions: [] });
  }

  const questionIds = questions.map((q) => q.id);
  const { data: optionRows, error: optionError } = await client
    .from("question_options")
    .select("id, question_id, text, sort_order")
    .in("question_id", questionIds)
    .order("sort_order", { ascending: true });

  if (optionError) {
    return NextResponse.json({ ok: false, error: "unexpected" }, { status: 500 });
  }

  const optionsByQuestion = new Map<string, Array<{ id: string; text: string }>>();
  for (const row of (optionRows ?? []) as Array<{
    id: string;
    question_id: string;
    text: string;
    sort_order: number;
  }>) {
    const list = optionsByQuestion.get(row.question_id) ?? [];
    list.push({ id: row.id, text: row.text });
    optionsByQuestion.set(row.question_id, list);
  }

  return NextResponse.json({
    ok: true,
    questions: questions.map((row) => ({
      id: row.id,
      questionText: row.prompt,
      explanation: row.explanation_darija || row.explanation_spanish || "",
      correctionVideoUrl: row.correction_video_path
        ? `/api/questions/${encodeURIComponent(row.id)}/correction-video/play`
        : null,
      position: Number(row.position ?? 0),
      answers: optionsByQuestion.get(row.id) ?? [],
    })),
  });
}
