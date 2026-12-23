import "server-only";

import { randomUUID } from "node:crypto";

import { getActiveStudent, requireStudentAccess } from "@/lib/auth/guards";
import { pickLocalized } from "@/lib/localization";
import {
  getServiceClient,
  isUuid,
  throwIfError,
  toIso,
  toIsoRequired,
} from "@/lib/supabase/data";

export type LessonProgressStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";

export type StudentLesson = {
  id: string;
  slug: string;
  moduleId: string;
  moduleSlug: string;
  moduleTitle: string;
  title: string;
  summary: string;
  durationMinutes: number;
  status: LessonProgressStatus;
  progressPercentage: number;
  lastAccessedAt: string | null;
  completedAt: string | null;
};

export type StudentModule = {
  id: string;
  slug: string;
  title: string;
  description: string;
  completedCount: number;
  totalCount: number;
  progressPercent: number;
  lessons: StudentLesson[];
};

export type LessonLibrary = {
  modules: StudentModule[];
  lessons: StudentLesson[];
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
  remainingLessons: number;
  overallPercent: number;
};

export type LessonDetail = StudentLesson & {
  content: string;
  moduleDescription: string;
};

export type TestAttemptSummary = {
  id: string;
  testId: string;
  testSlug: string;
  testTitle: string;
  kind: "PRACTICE" | "MOCK_EXAM";
  score: number;
  totalQuestions: number;
  percent: number;
  completedAt: string;
};

export type StudentTestSummary = {
  id: string;
  slug: string;
  kind: "PRACTICE" | "MOCK_EXAM";
  title: string;
  description: string;
  questionCount: number;
  attemptsCount: number;
  bestScorePercent: number | null;
  latestAttempt: TestAttemptSummary | null;
};

export type TestsOverview = {
  tests: StudentTestSummary[];
  attempts: TestAttemptSummary[];
  completedTests: number;
  bestScorePercent: number | null;
  latestAttempt: TestAttemptSummary | null;
};

export type StudentTestQuestion = {
  id: string;
  text: string;
  options: Array<{ id: string; text: string }>;
};

export type StudentTestDetail = {
  test: StudentTestSummary;
  questions: StudentTestQuestion[];
};

export type AttemptResultItem = {
  questionId: string;
  questionText: string;
  selectedOptionText: string;
  correctOptionText: string;
  isCorrect: boolean;
  explanation: string;
};

export type AttemptResult = {
  attempt: TestAttemptSummary;
  answers: AttemptResultItem[];
};

export type StudentDashboard = {
  library: LessonLibrary;
  tests: TestsOverview;
  continueLesson: StudentLesson | null;
  completedTests: number;
  bestScorePercent: number | null;
  latestAttempt: TestAttemptSummary | null;
};

type LessonRow = {
  module_id: string;
  module_slug: string;
  module_title_es: string;
  module_title_fr: string;
  module_title_ar: string;
  module_description_es: string;
  module_description_fr: string;
  module_description_ar: string;
  lesson_id: string;
  lesson_slug: string;
  title_es: string;
  title_fr: string;
  title_ar: string;
  summary_es: string;
  summary_fr: string;
  summary_ar: string;
  content_es: string;
  content_fr: string;
  content_ar: string;
  duration_minutes: number;
  progress_status: "IN_PROGRESS" | "COMPLETED" | null;
  progress_percentage: number | null;
  last_accessed_at: string | null;
  completed_at: string | null;
};

type ModuleRow = {
  id: string;
  slug: string;
  title_es: string;
  title_fr: string;
  title_ar: string;
  description_es: string;
  description_fr: string;
  description_ar: string;
  sort_order: number;
  created_at: string;
};

type ReadingLessonRow = {
  id: string;
  module_id: string;
  slug: string;
  title_es: string;
  title_fr: string;
  title_ar: string;
  summary_es: string;
  summary_fr: string;
  summary_ar: string;
  content_es: string;
  content_fr: string;
  content_ar: string;
  duration_minutes: number;
  sort_order: number;
  created_at: string;
};

type ProgressRow = {
  lesson_id: string;
  status: "IN_PROGRESS" | "COMPLETED";
  progress_percentage: number;
  last_accessed_at: string | null;
  completed_at: string | null;
};

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

async function loadLessonRows(studentId: string): Promise<LessonRow[]> {
  const client = getServiceClient();
  const [{ data: moduleData, error: moduleError }, { data: lessonData, error: lessonError }] =
    await Promise.all([
      client
        .from("reading_modules")
        .select(
          "id, slug, title_es, title_fr, title_ar, description_es, description_fr, description_ar, sort_order, created_at",
        )
        .eq("is_published", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      client
        .from("reading_lessons")
        .select(
          `id, module_id, slug, title_es, title_fr, title_ar, summary_es, summary_fr, summary_ar,
           content_es, content_fr, content_ar, duration_minutes, sort_order, created_at`,
        )
        .eq("is_published", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);
  throwIfError(moduleError, "Failed to load reading modules");
  throwIfError(lessonError, "Failed to load reading lessons");

  const modules = (moduleData ?? []) as ModuleRow[];
  const lessons = (lessonData ?? []) as ReadingLessonRow[];
  if (modules.length === 0 || lessons.length === 0) return [];

  const moduleIds = modules.map((row) => row.id);
  const publishedLessons = lessons.filter((lesson) => moduleIds.includes(lesson.module_id));
  if (publishedLessons.length === 0) return [];

  const lessonIds = publishedLessons.map((lesson) => lesson.id);
  const { data: progressData, error: progressError } = await client
    .from("reading_lesson_progress")
    .select("lesson_id, status, progress_percentage, last_accessed_at, completed_at")
    .eq("student_id", studentId)
    .in("lesson_id", lessonIds);
  throwIfError(progressError, "Failed to load reading lesson progress");

  const progressByLesson = new Map(
    ((progressData ?? []) as ProgressRow[]).map((row) => [row.lesson_id, row]),
  );

  const moduleById = new Map(modules.map((row) => [row.id, row]));
  const lessonOrder = new Map(modules.map((row, index) => [row.id, index]));

  const sortedLessons = [...publishedLessons].sort((a, b) => {
    const moduleOrderA = lessonOrder.get(a.module_id) ?? 0;
    const moduleOrderB = lessonOrder.get(b.module_id) ?? 0;
    return (
      moduleOrderA - moduleOrderB ||
      Number(a.sort_order) - Number(b.sort_order) ||
      String(a.created_at).localeCompare(String(b.created_at))
    );
  });

  return sortedLessons.flatMap((lesson) => {
    const module = moduleById.get(lesson.module_id);
    if (!module) return [];
    const progress = progressByLesson.get(lesson.id);
    return [
      {
        module_id: module.id,
        module_slug: module.slug,
        module_title_es: module.title_es,
        module_title_fr: module.title_fr,
        module_title_ar: module.title_ar,
        module_description_es: module.description_es,
        module_description_fr: module.description_fr,
        module_description_ar: module.description_ar,
        lesson_id: lesson.id,
        lesson_slug: lesson.slug,
        title_es: lesson.title_es,
        title_fr: lesson.title_fr,
        title_ar: lesson.title_ar,
        summary_es: lesson.summary_es,
        summary_fr: lesson.summary_fr,
        summary_ar: lesson.summary_ar,
        content_es: lesson.content_es,
        content_fr: lesson.content_fr,
        content_ar: lesson.content_ar,
        duration_minutes: Number(lesson.duration_minutes),
        progress_status: progress?.status ?? null,
        progress_percentage:
          progress?.progress_percentage === undefined || progress?.progress_percentage === null
            ? null
            : Number(progress.progress_percentage),
        last_accessed_at: toIso(progress?.last_accessed_at),
        completed_at: toIso(progress?.completed_at),
      },
    ];
  });
}

function mapLesson(row: LessonRow, locale: string): StudentLesson {
  const status: LessonProgressStatus = row.progress_status ?? "NOT_STARTED";

  return {
    id: row.lesson_id,
    slug: row.lesson_slug,
    moduleId: row.module_id,
    moduleSlug: row.module_slug,
    moduleTitle: pickLocalized(
      locale,
      row.module_title_es,
      row.module_title_fr,
      row.module_title_ar,
    ),
    title: pickLocalized(locale, row.title_es, row.title_fr, row.title_ar),
    summary: pickLocalized(locale, row.summary_es, row.summary_fr, row.summary_ar),
    durationMinutes: Number(row.duration_minutes),
    status,
    progressPercentage: status === "COMPLETED" ? 100 : Number(row.progress_percentage ?? 0),
    lastAccessedAt: row.last_accessed_at,
    completedAt: row.completed_at,
  };
}

function buildLibrary(rows: LessonRow[], locale: string): LessonLibrary {
  const modules = new Map<string, StudentModule>();
  const lessons: StudentLesson[] = [];

  for (const row of rows) {
    const lesson = mapLesson(row, locale);
    lessons.push(lesson);

    let moduleEntry = modules.get(row.module_id);
    if (!moduleEntry) {
      moduleEntry = {
        id: row.module_id,
        slug: row.module_slug,
        title: pickLocalized(locale, row.module_title_es, row.module_title_fr, row.module_title_ar),
        description: pickLocalized(
          locale,
          row.module_description_es,
          row.module_description_fr,
          row.module_description_ar,
        ),
        completedCount: 0,
        totalCount: 0,
        progressPercent: 0,
        lessons: [],
      };
      modules.set(row.module_id, moduleEntry);
    }

    moduleEntry.lessons.push(lesson);
    moduleEntry.totalCount += 1;

    if (lesson.status === "COMPLETED") {
      moduleEntry.completedCount += 1;
    }
  }

  const moduleList = [...modules.values()].map((module) => ({
    ...module,
    progressPercent: percent(module.completedCount, module.totalCount),
  }));

  const totalLessons = lessons.length;
  const completedLessons = lessons.filter((lesson) => lesson.status === "COMPLETED").length;
  const inProgressLessons = lessons.filter((lesson) => lesson.status === "IN_PROGRESS").length;

  return {
    modules: moduleList,
    lessons,
    totalLessons,
    completedLessons,
    inProgressLessons,
    remainingLessons: Math.max(totalLessons - completedLessons, 0),
    overallPercent: percent(completedLessons, totalLessons),
  };
}

type TestRow = {
  id: string;
  slug: string;
  kind: "PRACTICE" | "MOCK_EXAM";
  title_es: string;
  title_fr: string;
  title_ar: string;
  description_es: string;
  description_fr: string;
  description_ar: string;
  sort_order: number;
  created_at: string;
};

async function loadTestData(studentId: string, locale: string): Promise<TestsOverview> {
  const client = getServiceClient();
  const [{ data: testData, error: testError }, { data: attemptData, error: attemptError }] =
    await Promise.all([
      client
        .from("tests")
        .select(
          `id, slug, kind, title_es, title_fr, title_ar, description_es, description_fr,
           description_ar, sort_order, created_at`,
        )
        .eq("is_published", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      client
        .from("test_attempts")
        .select("id, test_id, score, total_questions, completed_at")
        .eq("student_id", studentId)
        .eq("status", "COMPLETED")
        .order("completed_at", { ascending: false }),
    ]);
  throwIfError(testError, "Failed to load tests");
  throwIfError(attemptError, "Failed to load test attempts");

  const testRows = (testData ?? []) as TestRow[];
  const attemptRows = (attemptData ?? []) as Array<{
    id: string;
    test_id: string;
    score: number;
    total_questions: number;
    completed_at: string;
  }>;

  const attemptTestIds = Array.from(new Set(attemptRows.map((row) => row.test_id)));
  const testMetaById = new Map<string, TestRow>(testRows.map((row) => [row.id, row]));
  if (attemptTestIds.length > 0) {
    const missingIds = attemptTestIds.filter((id) => !testMetaById.has(id));
    if (missingIds.length > 0) {
      const { data: extraTests, error: extraError } = await client
        .from("tests")
        .select(
          `id, slug, kind, title_es, title_fr, title_ar, description_es, description_fr,
           description_ar, sort_order, created_at`,
        )
        .in("id", missingIds);
      throwIfError(extraError, "Failed to load test attempts metadata");
      for (const row of (extraTests ?? []) as TestRow[]) {
        testMetaById.set(row.id, row);
      }
    }
  }

  const attempts: TestAttemptSummary[] = attemptRows.flatMap((row) => {
    const meta = testMetaById.get(row.test_id);
    if (!meta) return [];
    return [
      {
        id: row.id,
        testId: row.test_id,
        testSlug: meta.slug,
        testTitle: pickLocalized(locale, meta.title_es, meta.title_fr, meta.title_ar),
        kind: meta.kind,
        score: Number(row.score),
        totalQuestions: Number(row.total_questions),
        percent: percent(Number(row.score), Number(row.total_questions)),
        completedAt: toIsoRequired(row.completed_at),
      },
    ];
  });

  // Count published questions per test in memory.
  const testIds = testRows.map((row) => row.id);
  const publishedCountByTest = new Map<string, number>();
  if (testIds.length > 0) {
    const { data: testQuestionData, error: testQuestionError } = await client
      .from("test_questions")
      .select("test_id, question_id")
      .in("test_id", testIds);
    throwIfError(testQuestionError, "Failed to load test questions");

    const testQuestions = (testQuestionData ?? []) as Array<{
      test_id: string;
      question_id: string;
    }>;
    const questionIds = Array.from(new Set(testQuestions.map((row) => row.question_id)));
    const publishedQuestionIds = new Set<string>();
    if (questionIds.length > 0) {
      const { data: questionData, error: questionError } = await client
        .from("reading_questions")
        .select("id, is_published")
        .in("id", questionIds)
        .eq("is_published", true);
      throwIfError(questionError, "Failed to load reading questions");
      for (const row of (questionData ?? []) as Array<{ id: string }>) {
        publishedQuestionIds.add(row.id);
      }
    }
    for (const row of testQuestions) {
      if (!publishedQuestionIds.has(row.question_id)) continue;
      publishedCountByTest.set(row.test_id, (publishedCountByTest.get(row.test_id) ?? 0) + 1);
    }
  }

  const attemptsByTest = new Map<string, TestAttemptSummary[]>();
  for (const attempt of attempts) {
    const list = attemptsByTest.get(attempt.testId) ?? [];
    list.push(attempt);
    attemptsByTest.set(attempt.testId, list);
  }

  const tests: StudentTestSummary[] = testRows
    .filter((row) => (publishedCountByTest.get(row.id) ?? 0) > 0)
    .map((row) => {
      const testAttempts = attemptsByTest.get(row.id) ?? [];
      const bestScorePercent =
        testAttempts.length > 0
          ? Math.max(...testAttempts.map((attempt) => attempt.percent))
          : null;

      return {
        id: row.id,
        slug: row.slug,
        kind: row.kind,
        title: pickLocalized(locale, row.title_es, row.title_fr, row.title_ar),
        description: pickLocalized(
          locale,
          row.description_es,
          row.description_fr,
          row.description_ar,
        ),
        questionCount: publishedCountByTest.get(row.id) ?? 0,
        attemptsCount: testAttempts.length,
        bestScorePercent,
        latestAttempt: testAttempts[0] ?? null,
      };
    });

  return {
    tests,
    attempts,
    completedTests: attempts.length,
    bestScorePercent:
      attempts.length > 0 ? Math.max(...attempts.map((attempt) => attempt.percent)) : null,
    latestAttempt: attempts[0] ?? null,
  };
}

function chooseContinueLesson(library: LessonLibrary): StudentLesson | null {
  const inProgress = library.lessons
    .filter((lesson) => lesson.status === "IN_PROGRESS")
    .sort((a, b) => (b.lastAccessedAt ?? "").localeCompare(a.lastAccessedAt ?? ""));

  if (inProgress.length > 0) {
    return inProgress[0];
  }

  const firstPending = library.lessons.find((lesson) => lesson.status !== "COMPLETED");
  if (firstPending) {
    return firstPending;
  }

  const completed = library.lessons
    .filter((lesson) => lesson.status === "COMPLETED")
    .sort((a, b) => (b.lastAccessedAt ?? "").localeCompare(a.lastAccessedAt ?? ""));

  return completed[0] ?? null;
}

export async function getStudentDashboard(locale: string): Promise<StudentDashboard> {
  const user = await requireStudentAccess(locale);
  const [lessonRows, tests] = await Promise.all([
    loadLessonRows(user.id),
    loadTestData(user.id, locale),
  ]);
  const library = buildLibrary(lessonRows, locale);

  return {
    library,
    tests,
    continueLesson: chooseContinueLesson(library),
    completedTests: tests.completedTests,
    bestScorePercent: tests.bestScorePercent,
    latestAttempt: tests.latestAttempt,
  };
}

export async function getStudentLessonLibrary(locale: string): Promise<LessonLibrary> {
  const user = await requireStudentAccess(locale);
  const rows = await loadLessonRows(user.id);
  return buildLibrary(rows, locale);
}

export async function getStudentProgressData(locale: string) {
  const user = await requireStudentAccess(locale);
  const [lessonRows, tests] = await Promise.all([
    loadLessonRows(user.id),
    loadTestData(user.id, locale),
  ]);
  const library = buildLibrary(lessonRows, locale);
  return { library, tests };
}

export async function getStudentTestsOverview(locale: string): Promise<TestsOverview> {
  const user = await requireStudentAccess(locale);
  return loadTestData(user.id, locale);
}

export async function getLessonDetail(locale: string, slug: string) {
  const user = await requireStudentAccess(locale);
  const rows = await loadLessonRows(user.id);
  const index = rows.findIndex((row) => row.lesson_slug === slug);

  if (index === -1) {
    return null;
  }

  const row = rows[index];
  const base = mapLesson(row, locale);
  const lesson: LessonDetail = {
    ...base,
    content: pickLocalized(locale, row.content_es, row.content_fr, row.content_ar),
    moduleDescription: pickLocalized(
      locale,
      row.module_description_es,
      row.module_description_fr,
      row.module_description_ar,
    ),
  };

  return {
    lesson,
    previousLesson: index > 0 ? mapLesson(rows[index - 1], locale) : null,
    nextLesson: index < rows.length - 1 ? mapLesson(rows[index + 1], locale) : null,
  };
}

async function findPublishedLessonId(slug: string): Promise<string | null> {
  if (!slug) return null;
  const client = getServiceClient();
  const { data: lesson, error: lessonError } = await client
    .from("reading_lessons")
    .select("id, module_id")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  throwIfError(lessonError, "Failed to load reading lesson");
  if (!lesson) return null;

  const row = lesson as { id: string; module_id: string };
  const { data: module, error: moduleError } = await client
    .from("reading_modules")
    .select("id")
    .eq("id", row.module_id)
    .eq("is_published", true)
    .maybeSingle();
  throwIfError(moduleError, "Failed to load reading module");
  return module ? row.id : null;
}

export type LessonMutationResult =
  { ok: true; slug: string } | { ok: false, error: "unauthorized" | "notFound" | "unexpected" };

export async function startLesson(_locale: string, slug: string): Promise<LessonMutationResult> {
  const user = await getActiveStudent();
  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const lessonId = await findPublishedLessonId(slug);
  if (!lessonId) {
    return { ok: false, error: "notFound" };
  }

  const now = new Date().toISOString();

  try {
    const client = getServiceClient();
    const { data: existing, error: existingError } = await client
      .from("reading_lesson_progress")
      .select("id")
      .eq("student_id", user.id)
      .eq("lesson_id", lessonId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load lesson progress");

    if (existing) {
      const { error } = await client
        .from("reading_lesson_progress")
        .update({ last_accessed_at: now, updated_at: now })
        .eq("id", (existing as { id: string }).id);
      throwIfError(error, "Failed to update lesson progress");
    } else {
      const { error } = await client.from("reading_lesson_progress").insert({
        id: randomUUID(),
        student_id: user.id,
        lesson_id: lessonId,
        status: "IN_PROGRESS",
        progress_percentage: 0,
        last_accessed_at: now,
        completed_at: null,
        created_at: now,
        updated_at: now,
      });
      throwIfError(error, "Failed to start lesson");
    }

    return { ok: true, slug };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function completeLesson(_locale: string, slug: string): Promise<LessonMutationResult> {
  const user = await getActiveStudent();
  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const lessonId = await findPublishedLessonId(slug);
  if (!lessonId) {
    return { ok: false, error: "notFound" };
  }

  const now = new Date().toISOString();

  try {
    const client = getServiceClient();
    const { data: existing, error: existingError } = await client
      .from("reading_lesson_progress")
      .select("id, completed_at")
      .eq("student_id", user.id)
      .eq("lesson_id", lessonId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load lesson progress");

    if (existing) {
      const existingRow = existing as { id: string; completed_at: string | null };
      const { error } = await client
        .from("reading_lesson_progress")
        .update({
          status: "COMPLETED",
          progress_percentage: 100,
          completed_at: existingRow.completed_at ?? now,
          last_accessed_at: now,
          updated_at: now,
        })
        .eq("id", existingRow.id);
      throwIfError(error, "Failed to complete lesson");
    } else {
      const { error } = await client.from("reading_lesson_progress").insert({
        id: randomUUID(),
        student_id: user.id,
        lesson_id: lessonId,
        status: "COMPLETED",
        progress_percentage: 100,
        last_accessed_at: now,
        completed_at: now,
        created_at: now,
        updated_at: now,
      });
      throwIfError(error, "Failed to complete lesson");
    }

    return { ok: true, slug };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function getStudentTestDetail(locale: string, slug: string) {
  const user = await requireStudentAccess(locale);
  const test = (await loadTestData(user.id, locale)).tests.find((item) => item.slug === slug);

  if (!test) {
    return null;
  }

  const client = getServiceClient();
  const { data: testQuestionData, error: testQuestionError } = await client
    .from("test_questions")
    .select("question_id, sort_order")
    .eq("test_id", test.id)
    .order("sort_order", { ascending: true });
  throwIfError(testQuestionError, "Failed to load test questions");

  const links = (testQuestionData ?? []) as Array<{ question_id: string; sort_order: number }>;
  if (links.length === 0) return null;

  const questionIds = links.map((row) => row.question_id);
  const [{ data: questionData, error: questionError }, { data: optionData, error: optionError }] =
    await Promise.all([
      client
        .from("reading_questions")
        .select("id, text_es, text_fr, text_ar, created_at")
        .in("id", questionIds)
        .eq("is_published", true),
      client
        .from("reading_question_options")
        .select("id, question_id, text_es, text_fr, text_ar, sort_order")
        .in("question_id", questionIds)
        .order("sort_order", { ascending: true }),
    ]);
  throwIfError(questionError, "Failed to load reading questions");
  throwIfError(optionError, "Failed to load question options");

  const questionById = new Map(
    (
      (questionData ?? []) as Array<{
        id: string;
        text_es: string;
        text_fr: string;
        text_ar: string;
        created_at: string;
      }>
    ).map((row) => [row.id, row]),
  );

  const optionsByQuestion = new Map<string, Array<{ id: string; text: string }>>();
  for (const option of (optionData ?? []) as Array<{
    id: string;
    question_id: string;
    text_es: string;
    text_fr: string;
    text_ar: string;
    sort_order: number;
  }>) {
    const list = optionsByQuestion.get(option.question_id) ?? [];
    list.push({
      id: option.id,
      text: pickLocalized(locale, option.text_es, option.text_fr, option.text_ar),
    });
    optionsByQuestion.set(option.question_id, list);
  }

  const orderedQuestions = links
    .map((link) => questionById.get(link.question_id))
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

  const questions: StudentTestQuestion[] = orderedQuestions
    .map((row) => ({
      id: row.id,
      text: pickLocalized(locale, row.text_es, row.text_fr, row.text_ar),
      options: optionsByQuestion.get(row.id) ?? [],
    }))
    .filter((question) => question.options.length >= 2);

  if (questions.length === 0) {
    return null;
  }

  return { test, questions } satisfies StudentTestDetail;
}

export type SubmitTestResult =
  | { ok: true; attemptId: string }
  | { ok: false, error: "unauthorized" | "notFound" | "incomplete" | "unexpected" };

export async function submitTestAttempt(
  _locale: string,
  slug: string,
  answers: Record<string, string>,
): Promise<SubmitTestResult> {
  const user = await getActiveStudent();
  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return { ok: false, error: "incomplete" };
  }

  const answerEntries = Object.entries(answers);
  if (answerEntries.length > 500) {
    return { ok: false, error: "incomplete" };
  }

  const client = getServiceClient();
  const { data: testData, error: testError } = await client
    .from("tests")
    .select("id")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  throwIfError(testError, "Failed to load test");
  if (!testData) {
    return { ok: false, error: "notFound" };
  }
  const test = testData as { id: string };

  const { data: linkData, error: linkError } = await client
    .from("test_questions")
    .select("question_id, sort_order")
    .eq("test_id", test.id)
    .order("sort_order", { ascending: true });
  throwIfError(linkError, "Failed to load test questions");

  const links = (linkData ?? []) as Array<{ question_id: string; sort_order: number }>;
  if (links.length === 0) {
    return { ok: false, error: "notFound" };
  }

  const linkedIds = Array.from(new Set(links.map((row) => row.question_id)));
  const { data: questionData, error: questionError } = await client
    .from("reading_questions")
    .select("id, created_at")
    .in("id", linkedIds)
    .eq("is_published", true)
    .order("created_at", { ascending: true });
  throwIfError(questionError, "Failed to load reading questions");

  const questionOrder = new Map(
    ((questionData ?? []) as Array<{ id: string; created_at: string }>).map((row, index) => [
      row.id,
      index,
    ]),
  );
  const questionIds = links
    .map((link) => link.question_id)
    .filter((id) => questionOrder.has(id))
    .sort((a, b) => (questionOrder.get(a) ?? 0) - (questionOrder.get(b) ?? 0));

  if (questionIds.length === 0) {
    return { ok: false, error: "notFound" };
  }

  const { data: optionData, error: optionError } = await client
    .from("reading_question_options")
    .select("id, question_id, is_correct")
    .in("question_id", questionIds);
  throwIfError(optionError, "Failed to load question options");

  const optionsByQuestion = new Map<string, Map<string, boolean>>();
  for (const option of (optionData ?? []) as Array<{
    id: string;
    question_id: string;
    is_correct: boolean;
  }>) {
    const map = optionsByQuestion.get(option.question_id) ?? new Map<string, boolean>();
    map.set(option.id, option.is_correct === true);
    optionsByQuestion.set(option.question_id, map);
  }

  const graded: Array<{ questionId: string; optionId: string; isCorrect: boolean }> = [];

  for (const questionId of questionIds) {
    const selected = answers[questionId];
    if (typeof selected !== "string") {
      return { ok: false, error: "incomplete" };
    }

    const optionMap = optionsByQuestion.get(questionId);
    if (!optionMap || !optionMap.has(selected)) {
      return { ok: false, error: "incomplete" };
    }

    graded.push({ questionId, optionId: selected, isCorrect: optionMap.get(selected) === true });
  }

  const score = graded.filter((item) => item.isCorrect).length;
  const attemptId = randomUUID();
  const now = new Date().toISOString();

  try {
    const { error: attemptError } = await client.from("test_attempts").insert({
      id: attemptId,
      student_id: user.id,
      test_id: test.id,
      status: "COMPLETED",
      score,
      total_questions: graded.length,
      started_at: now,
      completed_at: now,
    });
    throwIfError(attemptError, "Failed to save test attempt");

    const { error: answersError } = await client.from("attempt_answers").insert(
      graded.map((item) => ({
        id: randomUUID(),
        attempt_id: attemptId,
        question_id: item.questionId,
        selected_option_id: item.optionId,
        is_correct: item.isCorrect,
      })),
    );
    if (answersError) {
      await client.from("test_attempts").delete().eq("id", attemptId);
      throwIfError(answersError, "Failed to save test answers");
    }

    return { ok: true, attemptId };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function getAttemptResult(
  locale: string,
  testSlug: string,
  attemptId: string,
): Promise<AttemptResult | null> {
  const user = await requireStudentAccess(locale);

  if (!isUuid(attemptId)) {
    return null;
  }

  const client = getServiceClient();
  const { data: attemptData, error: attemptError } = await client
    .from("test_attempts")
    .select("id, test_id, score, total_questions, completed_at")
    .eq("id", attemptId)
    .eq("student_id", user.id)
    .eq("status", "COMPLETED")
    .maybeSingle();
  throwIfError(attemptError, "Failed to load test attempt");
  if (!attemptData) return null;

  const attemptRow = attemptData as {
    id: string;
    test_id: string;
    score: number;
    total_questions: number;
    completed_at: string;
  };

  const { data: testData, error: testError } = await client
    .from("tests")
    .select("id, slug, kind, title_es, title_fr, title_ar")
    .eq("id", attemptRow.test_id)
    .eq("slug", testSlug)
    .maybeSingle();
  throwIfError(testError, "Failed to load test");
  if (!testData) return null;

  const testRow = testData as {
    id: string;
    slug: string;
    kind: "PRACTICE" | "MOCK_EXAM";
    title_es: string;
    title_fr: string;
    title_ar: string;
  };

  const [{ data: answerData, error: answerError }, { data: linkData, error: linkError }] =
    await Promise.all([
      client
        .from("attempt_answers")
        .select("question_id, selected_option_id, is_correct")
        .eq("attempt_id", attemptRow.id),
      client
        .from("test_questions")
        .select("question_id, sort_order")
        .eq("test_id", attemptRow.test_id)
        .order("sort_order", { ascending: true }),
    ]);
  throwIfError(answerError, "Failed to load attempt answers");
  throwIfError(linkError, "Failed to load attempt questions");

  const answers = (answerData ?? []) as Array<{
    question_id: string;
    selected_option_id: string;
    is_correct: boolean;
  }>;
  if (answers.length === 0) {
    return {
      attempt: {
        id: attemptRow.id,
        testId: attemptRow.test_id,
        testSlug: testRow.slug,
        testTitle: pickLocalized(locale, testRow.title_es, testRow.title_fr, testRow.title_ar),
        kind: testRow.kind,
        score: Number(attemptRow.score),
        totalQuestions: Number(attemptRow.total_questions),
        percent: percent(Number(attemptRow.score), Number(attemptRow.total_questions)),
        completedAt: toIsoRequired(attemptRow.completed_at),
      },
      answers: [],
    };
  }

  const questionIds = Array.from(new Set(answers.map((row) => row.question_id)));
  const selectedOptionIds = Array.from(
    new Set(answers.map((row) => row.selected_option_id)),
  );

  const [questionResult, selectedResult, correctResult] = await Promise.all([
    client
      .from("reading_questions")
      .select("id, text_es, text_fr, text_ar, explanation_es, explanation_fr, explanation_ar")
      .in("id", questionIds),
    client
      .from("reading_question_options")
      .select("id, text_es, text_fr, text_ar")
      .in("id", selectedOptionIds),
    client
      .from("reading_question_options")
      .select("id, question_id, text_es, text_fr, text_ar, sort_order")
      .in("question_id", questionIds)
      .eq("is_correct", true)
      .order("sort_order", { ascending: true }),
  ]);
  throwIfError(questionResult.error, "Failed to load reading questions");
  throwIfError(selectedResult.error, "Failed to load selected options");
  throwIfError(correctResult.error, "Failed to load correct options");

  const questionById = new Map(
    (
      (questionResult.data ?? []) as Array<{
        id: string;
        text_es: string;
        text_fr: string;
        text_ar: string;
        explanation_es: string;
        explanation_fr: string;
        explanation_ar: string;
      }>
    ).map((row) => [row.id, row]),
  );
  const selectedById = new Map(
    (
      (selectedResult.data ?? []) as Array<{
        id: string;
        text_es: string;
        text_fr: string;
        text_ar: string;
      }>
    ).map((row) => [row.id, row]),
  );
  const correctByQuestion = new Map<
    string,
    { text_es: string; text_fr: string; text_ar: string }
  >();
  for (const option of (correctResult.data ?? []) as Array<{
    id: string;
    question_id: string;
    text_es: string;
    text_fr: string;
    text_ar: string;
    sort_order: number;
  }>) {
    if (!correctByQuestion.has(option.question_id)) {
      correctByQuestion.set(option.question_id, option);
    }
  }

  const orderByQuestion = new Map(
    ((linkData ?? []) as Array<{ question_id: string; sort_order: number }>).map((row) => [
      row.question_id,
      Number(row.sort_order),
    ]),
  );

  const items = answers
    .flatMap((answer) => {
      const question = questionById.get(answer.question_id);
      const selected = selectedById.get(answer.selected_option_id);
      const correct = correctByQuestion.get(answer.question_id);
      if (!question || !selected || !correct) return [];
      return [
        {
          sortOrder: orderByQuestion.get(answer.question_id) ?? 0,
          item: {
            questionId: answer.question_id,
            questionText: pickLocalized(locale, question.text_es, question.text_fr, question.text_ar),
            selectedOptionText: pickLocalized(
              locale,
              selected.text_es,
              selected.text_fr,
              selected.text_ar,
            ),
            correctOptionText: pickLocalized(
              locale,
              correct.text_es,
              correct.text_fr,
              correct.text_ar,
            ),
            isCorrect: answer.is_correct === true,
            explanation: pickLocalized(
              locale,
              question.explanation_es,
              question.explanation_fr,
              question.explanation_ar,
            ),
          },
        },
      ];
    })
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((entry) => entry.item);

  return {
    attempt: {
      id: attemptRow.id,
      testId: attemptRow.test_id,
      testSlug: testRow.slug,
      testTitle: pickLocalized(locale, testRow.title_es, testRow.title_fr, testRow.title_ar),
      kind: testRow.kind,
      score: Number(attemptRow.score),
      totalQuestions: Number(attemptRow.total_questions),
      percent: percent(Number(attemptRow.score), Number(attemptRow.total_questions)),
      completedAt: toIsoRequired(attemptRow.completed_at),
    },
    answers: items,
  };
}
