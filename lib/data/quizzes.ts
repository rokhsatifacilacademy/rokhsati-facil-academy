import "server-only";

import { randomUUID } from "node:crypto";

import { getActiveAdmin } from "@/lib/auth/guards";
import { AUDIT_ACTIONS, writeAuditLog } from "@/lib/data/audit";
import { isSafeRecordId, type MutationResult } from "@/lib/data/academy";
import {
  getServiceClient,
  isUuid,
  throwIfError,
  toIsoRequired,
  uniqueValidUuids,
} from "@/lib/supabase/data";

export type AdminQuizQuestion = {
  id: string;
  prompt: string;
  questionType: "single" | "multiple";
  category: string;
  difficulty: "easy" | "medium" | "hard";
  isPublished: boolean;
  optionCount: number;
  sortOrder: number;
};

export type AdminQuiz = {
  id: string;
  title: string;
  description: string;
  lessonId: string | null;
  lessonTitle: string | null;
  passingScore: number;
  questionCount: number;
  assignedCount: number;
  timeLimitMinutes: number;
  isPublished: boolean;
  questions: AdminQuizQuestion[];
  createdAt: string;
  updatedAt: string;
};

export type QuizInput = {
  title: string;
  description?: string;
  lessonId?: string | null;
  passingScore: number | string;
  questionCount?: number | string;
  timeLimitMinutes: number | string;
  isPublished?: boolean;
};

export type AdminQuizAttempt = {
  id: string;
  quizId: string;
  quizTitle: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  lessonTitle: string | null;
  score: number;
  totalQuestions: number;
  mistakes: number;
  percent: number;
  passed: boolean;
  passingScore: number;
  completedAt: string;
};

function clean(value: unknown, max: number) {
  return typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, max)
    : "";
}

function integerInRange(value: unknown, min: number, max: number): number | null {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^-?\d+$/.test(value.trim())
        ? Number(value.trim())
        : NaN;
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

function validateQuizInput(input: QuizInput) {
  const title = clean(input?.title, 160);
  const description = clean(input?.description, 5000);
  const rawLesson = input?.lessonId;
  const lessonId =
    rawLesson === undefined || rawLesson === null || rawLesson === ""
      ? null
      : isSafeRecordId(rawLesson)
        ? rawLesson
        : ("invalid" as const);
  const passingScore = integerInRange(input?.passingScore, 0, 100);
  const questionCount = integerInRange(input?.questionCount ?? 0, 0, 500);
  const timeLimitMinutes = integerInRange(input?.timeLimitMinutes, 0, 600);

  if (
    title.length < 2 ||
    lessonId === "invalid" ||
    passingScore === null ||
    questionCount === null ||
    timeLimitMinutes === null
  ) {
    return null;
  }

  return {
    title,
    description,
    lessonId,
    passingScore,
    questionCount,
    timeLimitMinutes,
    isPublished: input?.isPublished === true,
  };
}

async function lessonExists(lessonId: string | null): Promise<boolean> {
  if (!lessonId) return true;
  const { data, error } = await getServiceClient()
    .from("lessons")
    .select("id")
    .eq("id", lessonId)
    .maybeSingle();
  throwIfError(error, "Failed to verify lesson");
  return Boolean(data);
}

async function readQuizQuestions(quizIds: string[]) {
  const map = new Map<string, AdminQuizQuestion[]>();
  const ids = uniqueValidUuids(quizIds);
  if (ids.length === 0) return map;

  const client = getServiceClient();
  const { data: linkData, error: linkError } = await client
    .from("quiz_questions")
    .select("quiz_id, question_id, sort_order")
    .in("quiz_id", ids)
    .order("sort_order", { ascending: true });
  throwIfError(linkError, "Failed to load quiz questions");

  const links = (linkData ?? []) as Array<{
    quiz_id: string;
    question_id: string;
    sort_order: number;
  }>;
  if (links.length === 0) return map;

  const questionIds = uniqueValidUuids(links.map((row) => row.question_id));
  if (questionIds.length === 0) return map;

  const [{ data: questionData, error: questionError }, { data: optionData, error: optionError }] =
    await Promise.all([
      client
        .from("questions")
        .select("id, prompt, question_type, category, difficulty, is_published")
        .in("id", questionIds),
      client.from("question_options").select("question_id").in("question_id", questionIds),
    ]);
  throwIfError(questionError, "Failed to load quiz question details");
  throwIfError(optionError, "Failed to count quiz question options");

  const questionById = new Map(
    (
      (questionData ?? []) as Array<{
        id: string;
        prompt: string;
        question_type: "single" | "multiple";
        category: string;
        difficulty: "easy" | "medium" | "hard";
        is_published: boolean;
      }>
    ).map((row) => [row.id, row]),
  );
  const optionCounts = new Map<string, number>();
  for (const row of (optionData ?? []) as Array<{ question_id: string }>) {
    optionCounts.set(row.question_id, (optionCounts.get(row.question_id) ?? 0) + 1);
  }

  for (const link of links) {
    const question = questionById.get(link.question_id);
    if (!question) continue;
    const list = map.get(link.quiz_id) ?? [];
    list.push({
      id: question.id,
      prompt: question.prompt,
      questionType: question.question_type,
      category: question.category,
      difficulty: question.difficulty,
      isPublished: question.is_published === true,
      optionCount: optionCounts.get(question.id) ?? 0,
      sortOrder: Number(link.sort_order),
    });
    map.set(link.quiz_id, list);
  }
  return map;
}

type QuizRow = {
  id: string;
  title: string;
  description: string;
  lesson_id: string | null;
  passing_score: number;
  question_count: number;
  time_limit_minutes: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
};

const QUIZ_COLUMNS = `id, title, description, lesson_id, passing_score, question_count,
  time_limit_minutes, is_published, created_at, updated_at`;

function mapQuiz(
  row: QuizRow,
  lessonTitle: string | null,
  questions: AdminQuizQuestion[],
): AdminQuiz {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    lessonId: row.lesson_id,
    lessonTitle,
    passingScore: Number(row.passing_score),
    questionCount: Number(row.question_count),
    assignedCount: questions.length,
    timeLimitMinutes: Number(row.time_limit_minutes),
    isPublished: row.is_published === true,
    questions,
    createdAt: toIsoRequired(row.created_at),
    updatedAt: toIsoRequired(row.updated_at),
  };
}

async function loadLessonTitles(lessonIds: Array<string | null>): Promise<Map<string, string>> {
  const ids = uniqueValidUuids(lessonIds);
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const { data, error } = await getServiceClient()
    .from("lessons")
    .select("id, title")
    .in("id", ids);
  throwIfError(error, "Failed to load lesson titles");
  for (const row of (data ?? []) as Array<{ id: string; title: string }>) {
    map.set(row.id, row.title);
  }
  return map;
}

export async function listAdminQuizzes(): Promise<AdminQuiz[]> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const { data, error } = await getServiceClient()
    .from("quizzes")
    .select(QUIZ_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(500);
  throwIfError(error, "Failed to load quizzes");

  const rows = (data ?? []) as QuizRow[];
  const [questionsMap, lessonTitles] = await Promise.all([
    readQuizQuestions(rows.map((row) => row.id)),
    loadLessonTitles(rows.map((row) => row.lesson_id)),
  ]);
  return rows.map((row) =>
    mapQuiz(
      row,
      row.lesson_id ? (lessonTitles.get(row.lesson_id) ?? null) : null,
      questionsMap.get(row.id) ?? [],
    ),
  );
}

export async function getAdminQuiz(quizId: string): Promise<AdminQuiz | null> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  if (!isSafeRecordId(quizId)) return null;
  const { data, error } = await getServiceClient()
    .from("quizzes")
    .select(QUIZ_COLUMNS)
    .eq("id", quizId)
    .maybeSingle();
  throwIfError(error, "Failed to load quiz");
  if (!data) return null;
  const row = data as QuizRow;
  const [questionsMap, lessonTitles] = await Promise.all([
    readQuizQuestions([quizId]),
    loadLessonTitles([row.lesson_id]),
  ]);
  return mapQuiz(
    row,
    row.lesson_id ? (lessonTitles.get(row.lesson_id) ?? null) : null,
    questionsMap.get(quizId) ?? [],
  );
}

export async function createQuiz(input: QuizInput): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  const data = validateQuizInput(input);
  if (!data) return { ok: false, error: "validation" };

  try {
    if (!(await lessonExists(data.lessonId))) return { ok: false, error: "notFound" };

    const id = randomUUID();
    const now = new Date().toISOString();
    const { error } = await getServiceClient().from("quizzes").insert({
      id,
      title: data.title,
      description: data.description,
      lesson_id: data.lessonId,
      passing_score: data.passingScore,
      question_count: data.questionCount,
      time_limit_minutes: data.timeLimitMinutes,
      is_published: data.isPublished,
      created_at: now,
      updated_at: now,
    });
    throwIfError(error, "Failed to create quiz");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.quizCreated, "quiz", id);
    return { ok: true, id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateQuiz(
  quizId: string,
  input: QuizInput,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(quizId)) return { ok: false, error: "notFound" };
  const data = validateQuizInput(input);
  if (!data) return { ok: false, error: "validation" };

  try {
    if (!(await lessonExists(data.lessonId))) return { ok: false, error: "notFound" };

    const client = getServiceClient();
    const { data: existing, error: existingError } = await client
      .from("quizzes")
      .select("id")
      .eq("id", quizId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load quiz");
    if (!existing) return { ok: false, error: "notFound" };

    const { error } = await client
      .from("quizzes")
      .update({
        title: data.title,
        description: data.description,
        lesson_id: data.lessonId,
        passing_score: data.passingScore,
        question_count: data.questionCount,
        time_limit_minutes: data.timeLimitMinutes,
        is_published: data.isPublished,
        updated_at: new Date().toISOString(),
      })
      .eq("id", quizId);
    throwIfError(error, "Failed to update quiz");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.quizUpdated, "quiz", quizId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function setQuizPublished(
  quizId: string,
  isPublished: boolean,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(quizId)) return { ok: false, error: "notFound" };
  const client = getServiceClient();

  try {
    const { data: quiz, error: quizError } = await client
      .from("quizzes")
      .select("id")
      .eq("id", quizId)
      .maybeSingle();
    throwIfError(quizError, "Failed to load quiz");
    if (!quiz) return { ok: false, error: "notFound" };

    if (isPublished) {
      const { count, error: countError } = await client
        .from("quiz_questions")
        .select("question_id", { count: "exact", head: true })
        .eq("quiz_id", quizId);
      throwIfError(countError, "Failed to count quiz questions");
      if (Number(count ?? 0) === 0) return { ok: false, error: "validation" };
    }

    const { error } = await client
      .from("quizzes")
      .update({
        is_published: isPublished === true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", quizId);
    throwIfError(error, "Failed to update quiz publication");
    await writeAuditLog(
      admin.id,
      isPublished ? AUDIT_ACTIONS.quizPublished : AUDIT_ACTIONS.quizUnpublished,
      "quiz",
      quizId,
    );
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function deleteQuiz(quizId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(quizId)) return { ok: false, error: "notFound" };
  try {
    const { data, error } = await getServiceClient()
      .from("quizzes")
      .delete()
      .eq("id", quizId)
      .select("id");
    throwIfError(error, "Failed to delete quiz");
    if (!data || data.length === 0) return { ok: false, error: "notFound" };
    await writeAuditLog(admin.id, AUDIT_ACTIONS.quizDeleted, "quiz", quizId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function setQuizQuestions(
  quizId: string,
  questionIds: string[],
): Promise<MutationResult<{ count: number }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(quizId)) return { ok: false, error: "notFound" };
  if (!Array.isArray(questionIds)) return { ok: false, error: "validation" };

  const ids = Array.from(new Set(questionIds.map(String)));
  if (ids.length > 500 || !ids.every(isSafeRecordId)) {
    return { ok: false, error: "validation" };
  }

  const client = getServiceClient();
  try {
    const { data: quiz, error: quizError } = await client
      .from("quizzes")
      .select("id")
      .eq("id", quizId)
      .maybeSingle();
    throwIfError(quizError, "Failed to load quiz");
    if (!quiz) return { ok: false, error: "notFound" };

    if (ids.length > 0) {
      const { data: found, error: foundError } = await client
        .from("questions")
        .select("id")
        .in("id", ids);
      throwIfError(foundError, "Failed to verify questions");
      const foundIds = new Set(((found ?? []) as Array<{ id: string }>).map((row) => row.id));
      if (ids.some((id) => !foundIds.has(id))) {
        return { ok: false, error: "notFound" };
      }
    }

    const now = new Date().toISOString();
    const { error: deleteError } = await client
      .from("quiz_questions")
      .delete()
      .eq("quiz_id", quizId);
    throwIfError(deleteError, "Failed to replace quiz questions");

    if (ids.length > 0) {
      const { error: insertError } = await client.from("quiz_questions").insert(
        ids.map((questionId, index) => ({
          quiz_id: quizId,
          question_id: questionId,
          sort_order: index,
        })),
      );
      throwIfError(insertError, "Failed to save quiz questions");
    }

    const { error: updateError } = await client
      .from("quizzes")
      .update({ question_count: ids.length, updated_at: now })
      .eq("id", quizId);
    throwIfError(updateError, "Failed to update quiz question count");

    await writeAuditLog(admin.id, AUDIT_ACTIONS.quizQuestionsUpdated, "quiz", quizId, {
      count: ids.length,
    });
    return { ok: true, count: ids.length };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function listAdminQuizAttempts(filters?: {
  studentId?: string;
  quizId?: string;
  limit?: number;
}): Promise<AdminQuizAttempt[]> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const client = getServiceClient();

  const limit =
    typeof filters?.limit === "number" && Number.isInteger(filters.limit)
      ? Math.min(500, Math.max(1, filters.limit))
      : 200;

  let query = client
    .from("quiz_attempts")
    .select(
      "id, quiz_id, student_id, score, total_questions, mistakes, passed, completed_at",
    )
    .order("completed_at", { ascending: false })
    .limit(limit);
  if (filters?.studentId && isUuid(filters.studentId)) {
    query = query.eq("student_id", filters.studentId);
  }
  if (filters?.quizId && isUuid(filters.quizId)) {
    query = query.eq("quiz_id", filters.quizId);
  }
  const { data, error } = await query;
  throwIfError(error, "Failed to load quiz attempts");

  const rows = (data ?? []) as Array<{
    id: string;
    quiz_id: string;
    student_id: string;
    score: number;
    total_questions: number;
    mistakes: number;
    passed: boolean;
    completed_at: string;
  }>;
  if (rows.length === 0) return [];

  const quizIds = uniqueValidUuids(rows.map((row) => row.quiz_id));
  const studentIds = uniqueValidUuids(rows.map((row) => row.student_id));

  const [quizResult, studentResult] = await Promise.all([
    quizIds.length > 0
      ? client.from("quizzes").select("id, title, passing_score, lesson_id").in("id", quizIds)
      : Promise.resolve({ data: [], error: null }),
    studentIds.length > 0
      ? client
          .from("student_profiles")
          .select("id, full_name, email")
          .in("id", studentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfError(quizResult.error, "Failed to load quiz attempt quizzes");
  throwIfError(studentResult.error, "Failed to load quiz attempt students");

  const quizById = new Map(
    (
      (quizResult.data ?? []) as Array<{
        id: string;
        title: string;
        passing_score: number;
        lesson_id: string | null;
      }>
    ).map((row) => [row.id, row]),
  );
  const studentById = new Map(
    (
      (studentResult.data ?? []) as Array<{
        id: string;
        full_name: string;
        email: string;
      }>
    ).map((row) => [row.id, row]),
  );
  const lessonTitles = await loadLessonTitles(
    Array.from(quizById.values()).map((row) => row.lesson_id),
  );

  return rows
    .map((row) => {
      const quiz = quizById.get(row.quiz_id);
      const student = studentById.get(row.student_id);
      if (!quiz || !student) return null;
      return {
        id: row.id,
        quizId: row.quiz_id,
        quizTitle: quiz.title,
        studentId: row.student_id,
        studentName: student.full_name,
        studentEmail: student.email,
        lessonTitle: quiz.lesson_id ? (lessonTitles.get(quiz.lesson_id) ?? null) : null,
        score: Number(row.score),
        totalQuestions: Number(row.total_questions),
        mistakes: Number(row.mistakes),
        percent:
          Number(row.total_questions) > 0
            ? Math.round((Number(row.score) / Number(row.total_questions)) * 100)
            : 0,
        passed: row.passed === true,
        passingScore: Number(quiz.passing_score),
        completedAt: toIsoRequired(row.completed_at),
      } satisfies AdminQuizAttempt;
    })
    .filter((row): row is AdminQuizAttempt => row !== null);
}

/** Full quiz + options for admin preview before publishing (correct answers included). */
export async function getAdminQuizPreview(quizId: string): Promise<{
  quiz: AdminQuiz;
  questions: Array<{
    id: string;
    prompt: string;
    questionType: "single" | "multiple";
    explanationDarija: string;
    explanationSpanish: string;
    category: string;
    difficulty: "easy" | "medium" | "hard";
    isPublished: boolean;
    options: Array<{ id: string; text: string; isCorrect: boolean }>;
  }>;
} | null> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const quiz = await getAdminQuiz(quizId);
  if (!quiz) return null;

  const client = getServiceClient();
  const { data: linkData, error: linkError } = await client
    .from("quiz_questions")
    .select("question_id, sort_order")
    .eq("quiz_id", quizId)
    .order("sort_order", { ascending: true });
  throwIfError(linkError, "Failed to load quiz questions");

  const links = (linkData ?? []) as Array<{ question_id: string; sort_order: number }>;
  if (links.length === 0) return { quiz, questions: [] };

  const questionIds = links.map((row) => row.question_id);
  const [{ data: questionData, error: questionError }, { data: optionData, error: optionError }] =
    await Promise.all([
      client
        .from("questions")
        .select(
          `id, prompt, question_type, explanation_darija, explanation_spanish,
           category, difficulty, is_published`,
        )
        .in("id", questionIds),
      client
        .from("question_options")
        .select("id, question_id, text, is_correct, sort_order")
        .in("question_id", questionIds)
        .order("sort_order", { ascending: true }),
    ]);
  throwIfError(questionError, "Failed to load quiz question details");
  throwIfError(optionError, "Failed to load quiz question options");

  const questionById = new Map(
    (
      (questionData ?? []) as Array<{
        id: string;
        prompt: string;
        question_type: "single" | "multiple";
        explanation_darija: string;
        explanation_spanish: string;
        category: string;
        difficulty: "easy" | "medium" | "hard";
        is_published: boolean;
      }>
    ).map((row) => [row.id, row]),
  );
  const optionsByQuestion = new Map<
    string,
    Array<{ id: string; text: string; isCorrect: boolean }>
  >();
  for (const option of (optionData ?? []) as Array<{
    id: string;
    question_id: string;
    text: string;
    is_correct: boolean;
    sort_order: number;
  }>) {
    const list = optionsByQuestion.get(option.question_id) ?? [];
    list.push({ id: option.id, text: option.text, isCorrect: option.is_correct === true });
    optionsByQuestion.set(option.question_id, list);
  }

  const questions = links
    .map((link) => {
      const row = questionById.get(link.question_id);
      if (!row) return null;
      return {
        id: row.id,
        prompt: row.prompt,
        questionType: row.question_type,
        explanationDarija: row.explanation_darija,
        explanationSpanish: row.explanation_spanish,
        category: row.category,
        difficulty: row.difficulty,
        isPublished: row.is_published === true,
        options: optionsByQuestion.get(row.id) ?? [],
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  return { quiz, questions };
}
