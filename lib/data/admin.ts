import "server-only";

import { getActiveAdmin } from "@/lib/auth/guards";
import type { UserStatus } from "@/lib/auth/session";
import {
  escapePostgrestLike,
  getServiceClient,
  isUuid,
  mapStatusFromDb,
  mapStatusToDb,
  throwIfError,
  toIso,
  toIsoRequired,
} from "@/lib/supabase/data";

export type AdminStudentListItem = {
  id: string;
  fullName: string;
  email: string;
  username: string | null;
  whatsapp: string | null;
  preferredLanguage: "es" | "fr" | "ar";
  status: UserStatus;
  createdAt: string;
  activatedAt: string | null;
  lastLoginAt: string | null;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  attemptsCount: number;
  quizAttemptsCount: number;
  examAttemptsCount: number;
  bestScorePercent: number | null;
};

export type AdminStats = {
  totalStudents: number;
  activeStudents: number;
  pendingStudents: number;
  suspendedStudents: number;
  inactiveStudents: number;
  totalLessons: number;
  totalTests: number;
  totalAttempts: number;
  totalAcademyLessons: number;
  totalVideos: number;
  totalQuestions: number;
  totalQuizzes: number;
  totalSimulations: number;
  completedExams: number;
};

export type AdminStudentDetail = {
  student: AdminStudentListItem;
  lessons: Array<{
    id: string;
    slug: string;
    titleEs: string;
    titleFr: string;
    titleAr: string;
    moduleTitleEs: string;
    moduleTitleFr: string;
    moduleTitleAr: string;
    status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
    progressPercentage: number;
    lastAccessedAt: string | null;
    completedAt: string | null;
  }>;
  academyLessons: Array<{
    id: string;
    title: string;
    courseTitle: string;
    lessonOrder: number;
    durationSeconds: number | null;
    isPublished: boolean;
    isFree: boolean;
    completed: boolean;
    watchedSeconds: number;
    lastWatchedAt: string | null;
  }>;
  attempts: Array<{
    id: string;
    testTitleEs: string;
    testTitleFr: string;
    testTitleAr: string;
    score: number;
    totalQuestions: number;
    percent: number;
    completedAt: string;
  }>;
  quizAttempts: Array<{
    id: string;
    quizTitle: string;
    lessonTitle: string | null;
    score: number;
    totalQuestions: number;
    mistakes: number;
    percent: number;
    passed: boolean;
    passingScore: number;
    completedAt: string;
  }>;
  simulationAttempts: Array<{
    id: string;
    simulationTitle: string;
    score: number;
    totalQuestions: number;
    mistakes: number;
    percent: number;
    passed: boolean;
    passingScore: number;
    durationSeconds: number | null;
    completedAt: string;
  }>;
};

async function assertAdminContext() {
  const admin = await getActiveAdmin();
  if (!admin) {
    throw new Error("Unauthorized");
  }
  return admin;
}

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

function maxOf(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return valid.length > 0 ? Math.max(...valid) : null;
}

export async function getPublishedLessonCount(): Promise<number> {
  const client = getServiceClient();
  const { data: modules, error: modulesError } = await client
    .from("reading_modules")
    .select("id")
    .eq("is_published", true);
  throwIfError(modulesError, "Failed to load reading modules");
  const moduleIds = ((modules ?? []) as Array<{ id: string }>).map((row) => row.id);
  if (moduleIds.length === 0) return 0;

  const { count, error } = await client
    .from("reading_lessons")
    .select("id", { count: "exact", head: true })
    .eq("is_published", true)
    .in("module_id", moduleIds);
  throwIfError(error, "Failed to count reading lessons");
  return Number(count ?? 0);
}

export async function getPublishedAcademyLessonCount(): Promise<number> {
  const client = getServiceClient();
  const { data: courses, error: coursesError } = await client
    .from("courses")
    .select("id")
    .eq("is_published", true);
  throwIfError(coursesError, "Failed to load courses");
  const courseIds = ((courses ?? []) as Array<{ id: string }>).map((row) => row.id);
  if (courseIds.length === 0) return 0;

  const { count, error } = await client
    .from("lessons")
    .select("id", { count: "exact", head: true })
    .eq("is_published", true)
    .in("course_id", courseIds);
  throwIfError(error, "Failed to count academy lessons");
  return Number(count ?? 0);
}

/** @deprecated Async alias kept for older imports. */
export async function getPublishedAcademyLessonCountSync(): Promise<number> {
  return getPublishedAcademyLessonCount();
}

export async function getAdminStats(): Promise<AdminStats> {
  await assertAdminContext();
  const client = getServiceClient();

  const [
    statusResult,
    totalLessons,
    testsResult,
    legacyAttemptsResult,
    academyLessons,
    videosResult,
    questionsResult,
    quizzesResult,
    simulationsResult,
    quizAttemptsResult,
    simulationAttemptsResult,
  ] = await Promise.all([
    client.from("student_profiles").select("status").eq("role", "student"),
    getPublishedLessonCount(),
    client.from("tests").select("id", { count: "exact", head: true }).eq("is_published", true),
    client
      .from("test_attempts")
      .select("id", { count: "exact", head: true })
      .eq("status", "COMPLETED"),
    getPublishedAcademyLessonCount(),
    client
      .from("lessons")
      .select("id", { count: "exact", head: true })
      .eq("video_upload_status", "ready"),
    client.from("questions").select("id", { count: "exact", head: true }),
    client.from("quizzes").select("id", { count: "exact", head: true }),
    client.from("simulations").select("id", { count: "exact", head: true }),
    client.from("quiz_attempts").select("id", { count: "exact", head: true }),
    client.from("simulation_attempts").select("id", { count: "exact", head: true }),
  ]);

  throwIfError(statusResult.error, "Failed to load student statuses");
  throwIfError(testsResult.error, "Failed to count tests");
  throwIfError(legacyAttemptsResult.error, "Failed to count legacy attempts");
  throwIfError(videosResult.error, "Failed to count videos");
  throwIfError(questionsResult.error, "Failed to count questions");
  throwIfError(quizzesResult.error, "Failed to count quizzes");
  throwIfError(simulationsResult.error, "Failed to count simulations");
  throwIfError(quizAttemptsResult.error, "Failed to count quiz attempts");
  throwIfError(simulationAttemptsResult.error, "Failed to count simulation attempts");

  const statusRows = (statusResult.data ?? []) as Array<{ status: string }>;
  const byStatus = new Map<string, number>();
  for (const row of statusRows) {
    const status = mapStatusFromDb(row.status);
    byStatus.set(status, (byStatus.get(status) ?? 0) + 1);
  }

  return {
    totalStudents: statusRows.length,
    activeStudents: byStatus.get("ACTIVE") ?? 0,
    pendingStudents: byStatus.get("PENDING") ?? 0,
    suspendedStudents: byStatus.get("SUSPENDED") ?? 0,
    inactiveStudents: byStatus.get("INACTIVE") ?? 0,
    totalLessons,
    totalTests: Number(testsResult.count ?? 0),
    totalAttempts:
      Number(legacyAttemptsResult.count ?? 0) +
      Number(quizAttemptsResult.count ?? 0) +
      Number(simulationAttemptsResult.count ?? 0),
    totalAcademyLessons: academyLessons,
    totalVideos: Number(videosResult.count ?? 0),
    totalQuestions: Number(questionsResult.count ?? 0),
    totalQuizzes: Number(quizzesResult.count ?? 0),
    totalSimulations: Number(simulationsResult.count ?? 0),
    completedExams:
      Number(quizAttemptsResult.count ?? 0) + Number(simulationAttemptsResult.count ?? 0),
  };
}

type ProfileRow = {
  id: string;
  full_name: string;
  email: string;
  username: string | null;
  whatsapp: string | null;
  preferred_language: "es" | "fr" | "ar";
  status: string;
  created_at: string;
  activated_at: string | null;
  last_login_at: string | null;
};

type AttemptStat = {
  student_id: string;
  score: number;
  total_questions: number;
};

type StudentAggregates = {
  completedByStudent: Map<string, number>;
  legacyByStudent: Map<string, AttemptStat[]>;
  quizByStudent: Map<string, AttemptStat[]>;
  simulationByStudent: Map<string, AttemptStat[]>;
};

async function loadStudentAggregates(
  studentIds: string[],
): Promise<{ aggregates: StudentAggregates; publishedLessonIds: string[] }> {
  const client = getServiceClient();
  const aggregates: StudentAggregates = {
    completedByStudent: new Map(),
    legacyByStudent: new Map(),
    quizByStudent: new Map(),
    simulationByStudent: new Map(),
  };

  if (studentIds.length === 0) {
    return { aggregates, publishedLessonIds: [] };
  }

  const [{ data: courses, error: coursesError }, { data: legacy, error: legacyError }, { data: quizzes, error: quizzesError }, { data: simulations, error: simulationsError }] =
    await Promise.all([
      client.from("courses").select("id").eq("is_published", true),
      client
        .from("test_attempts")
        .select("student_id, score, total_questions")
        .eq("status", "COMPLETED")
        .in("student_id", studentIds),
      client
        .from("quiz_attempts")
        .select("student_id, score, total_questions")
        .in("student_id", studentIds),
      client
        .from("simulation_attempts")
        .select("student_id, score, total_questions")
        .in("student_id", studentIds),
    ]);

  throwIfError(coursesError, "Failed to load courses");
  throwIfError(legacyError, "Failed to load legacy attempts");
  throwIfError(quizzesError, "Failed to load quiz attempts");
  throwIfError(simulationsError, "Failed to load simulation attempts");

  const courseIds = ((courses ?? []) as Array<{ id: string }>).map((row) => row.id);
  let publishedLessonIds: string[] = [];
  if (courseIds.length > 0) {
    const { data: lessons, error: lessonsError } = await client
      .from("lessons")
      .select("id")
      .eq("is_published", true)
      .in("course_id", courseIds);
    throwIfError(lessonsError, "Failed to load lessons");
    publishedLessonIds = ((lessons ?? []) as Array<{ id: string }>).map((row) => row.id);
  }

  if (publishedLessonIds.length > 0) {
    const { data: progress, error: progressError } = await client
      .from("lesson_progress")
      .select("student_id")
      .eq("completed", true)
      .in("student_id", studentIds)
      .in("lesson_id", publishedLessonIds);
    throwIfError(progressError, "Failed to load lesson progress");
    for (const row of (progress ?? []) as Array<{ student_id: string }>) {
      aggregates.completedByStudent.set(
        row.student_id,
        (aggregates.completedByStudent.get(row.student_id) ?? 0) + 1,
      );
    }
  }

  const push = (map: Map<string, AttemptStat[]>, row: AttemptStat) => {
    const list = map.get(row.student_id) ?? [];
    list.push(row);
    map.set(row.student_id, list);
  };
  for (const row of (legacy ?? []) as AttemptStat[]) push(aggregates.legacyByStudent, row);
  for (const row of (quizzes ?? []) as AttemptStat[]) push(aggregates.quizByStudent, row);
  for (const row of (simulations ?? []) as AttemptStat[]) push(aggregates.simulationByStudent, row);

  return { aggregates, publishedLessonIds };
}

function mapStudent(
  row: ProfileRow,
  aggregates: StudentAggregates,
  totalLessons: number,
): AdminStudentListItem {
  const completedLessons = aggregates.completedByStudent.get(row.id) ?? 0;
  const legacy = aggregates.legacyByStudent.get(row.id) ?? [];
  const quiz = aggregates.quizByStudent.get(row.id) ?? [];
  const simulation = aggregates.simulationByStudent.get(row.id) ?? [];

  const bestOf = (attempts: AttemptStat[]) =>
    attempts.map((attempt) =>
      Number(attempt.total_questions) > 0
        ? (Number(attempt.score) * 100) / Number(attempt.total_questions)
        : null,
    );

  const bestScorePercent = maxOf([...bestOf(legacy), ...bestOf(quiz), ...bestOf(simulation)]);

  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    username: row.username,
    whatsapp: row.whatsapp,
    preferredLanguage: row.preferred_language,
    status: mapStatusFromDb(row.status),
    createdAt: toIsoRequired(row.created_at),
    activatedAt: toIso(row.activated_at),
    lastLoginAt: toIso(row.last_login_at),
    completedLessons,
    totalLessons,
    progressPercent: percent(completedLessons, totalLessons),
    attemptsCount: legacy.length + quiz.length + simulation.length,
    quizAttemptsCount: quiz.length,
    examAttemptsCount: simulation.length,
    bestScorePercent: bestScorePercent === null ? null : Math.round(bestScorePercent),
  };
}

const PROFILE_COLUMNS = `id, full_name, email, username, whatsapp, preferred_language, status,
  created_at, activated_at, last_login_at`;

export async function listAdminStudents(filters: {
  query?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  students: AdminStudentListItem[];
  total: number;
  totalLessons: number;
  page: number;
  pageSize: number;
  pageCount: number;
}> {
  await assertAdminContext();
  const client = getServiceClient();
  const totalLessons = await getPublishedAcademyLessonCount();

  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(filters.pageSize ?? 50)));
  const offset = (page - 1) * pageSize;

  const query = (filters.query ?? "").trim().slice(0, 120).toLowerCase();
  const allowedStatuses: UserStatus[] = ["PENDING", "ACTIVE", "SUSPENDED", "INACTIVE"];
  const statusFilter =
    filters.status && allowedStatuses.includes(filters.status as UserStatus)
      ? (filters.status as UserStatus)
      : null;

  let dbQuery = client
    .from("student_profiles")
    .select(PROFILE_COLUMNS, { count: "exact" })
    .eq("role", "student")
    .order("created_at", { ascending: false });

  if (statusFilter) {
    dbQuery = dbQuery.eq("status", mapStatusToDb(statusFilter));
  }

  if (query) {
    const escaped = escapePostgrestLike(query);
    const like = `%${escaped}%`;
    dbQuery = dbQuery.or(
      `full_name.ilike.${like},email.ilike.${like},username.ilike.${like},whatsapp.ilike.${like}`,
    );
  }

  const { data, error, count } = await dbQuery.range(offset, offset + pageSize - 1);
  throwIfError(error, "Failed to load students");

  const rows = (data ?? []) as ProfileRow[];
  const { aggregates } = await loadStudentAggregates(rows.map((row) => row.id));

  const total = Number(count ?? 0);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return {
    students: rows.map((row) => mapStudent(row, aggregates, totalLessons)),
    total,
    totalLessons,
    page,
    pageSize,
    pageCount,
  };
}

export async function getAdminStudentDetail(studentId: string): Promise<AdminStudentDetail | null> {
  await assertAdminContext();

  if (!isUuid(studentId)) {
    return null;
  }

  const client = getServiceClient();
  const totalLessons = await getPublishedAcademyLessonCount();

  const { data: profileData, error: profileError } = await client
    .from("student_profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", studentId)
    .eq("role", "student")
    .maybeSingle();
  throwIfError(profileError, "Failed to load student");

  const profile = (profileData as ProfileRow | null) ?? null;
  if (!profile) {
    return null;
  }

  const { aggregates } = await loadStudentAggregates([studentId]);

  // Legacy reading lessons + progress.
  const { data: modules, error: modulesError } = await client
    .from("reading_modules")
    .select("id, title_es, title_fr, title_ar, sort_order, created_at")
    .eq("is_published", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  throwIfError(modulesError, "Failed to load reading modules");
  const moduleRows = (modules ?? []) as Array<{
    id: string;
    title_es: string;
    title_fr: string;
    title_ar: string;
    sort_order: number;
    created_at: string;
  }>;
  const moduleById = new Map(moduleRows.map((row) => [row.id, row]));
  const moduleIds = moduleRows.map((row) => row.id);

  let lessonRows: Array<{
    id: string;
    slug: string;
    module_id: string;
    title_es: string;
    title_fr: string;
    title_ar: string;
    sort_order: number;
    created_at: string;
  }> = [];
  if (moduleIds.length > 0) {
    const { data: readingLessons, error: readingLessonsError } = await client
      .from("reading_lessons")
      .select("id, slug, module_id, title_es, title_fr, title_ar, sort_order, created_at")
      .eq("is_published", true)
      .in("module_id", moduleIds);
    throwIfError(readingLessonsError, "Failed to load reading lessons");
    lessonRows = (readingLessons ?? []) as typeof lessonRows;
  }

  const lessonIds = lessonRows.map((row) => row.id);
  const progressByLesson = new Map<
    string,
    {
      status: "IN_PROGRESS" | "COMPLETED";
      progress_percentage: number;
      last_accessed_at: string | null;
      completed_at: string | null;
    }
  >();
  if (lessonIds.length > 0) {
    const { data: progress, error: progressError } = await client
      .from("reading_lesson_progress")
      .select("lesson_id, status, progress_percentage, last_accessed_at, completed_at")
      .eq("student_id", studentId)
      .in("lesson_id", lessonIds);
    throwIfError(progressError, "Failed to load reading progress");
    for (const row of (progress ?? []) as Array<{
      lesson_id: string;
      status: "IN_PROGRESS" | "COMPLETED";
      progress_percentage: number;
      last_accessed_at: string | null;
      completed_at: string | null;
    }>) {
      progressByLesson.set(row.lesson_id, row);
    }
  }

  const sortedLessons = [...lessonRows].sort((a, b) => {
    const moduleA = moduleById.get(a.module_id)!;
    const moduleB = moduleById.get(b.module_id)!;
    return (
      moduleA.sort_order - moduleB.sort_order ||
      String(moduleA.created_at).localeCompare(String(moduleB.created_at)) ||
      a.sort_order - b.sort_order ||
      String(a.created_at).localeCompare(String(b.created_at))
    );
  });

  // Academy published lessons + progress.
  const { data: courses, error: coursesError } = await client
    .from("courses")
    .select("id, title, sort_order, created_at")
    .eq("is_published", true);
  throwIfError(coursesError, "Failed to load courses");
  const courseRows = (courses ?? []) as Array<{
    id: string;
    title: string;
    sort_order: number;
    created_at: string;
  }>;
  const courseById = new Map(courseRows.map((row) => [row.id, row]));
  const courseIds = courseRows.map((row) => row.id);

  let academyRows: Array<{
    id: string;
    course_id: string;
    title: string;
    lesson_order: number;
    duration_seconds: number | null;
    is_published: boolean;
    is_free: boolean;
    created_at: string;
  }> = [];
  if (courseIds.length > 0) {
    const { data: academyLessons, error: academyError } = await client
      .from("lessons")
      .select(
        "id, course_id, title, lesson_order, duration_seconds, is_published, is_free, created_at",
      )
      .eq("is_published", true)
      .in("course_id", courseIds);
    throwIfError(academyError, "Failed to load academy lessons");
    academyRows = (academyLessons ?? []) as typeof academyRows;
  }

  const academyIds = academyRows.map((row) => row.id);
  const academyProgressByLesson = new Map<
    string,
    { completed: boolean; watched_seconds: number; last_watched_at: string | null }
  >();
  if (academyIds.length > 0) {
    const { data: academyProgress, error: academyProgressError } = await client
      .from("lesson_progress")
      .select("lesson_id, completed, watched_seconds, last_watched_at")
      .eq("student_id", studentId)
      .in("lesson_id", academyIds);
    throwIfError(academyProgressError, "Failed to load academy progress");
    for (const row of (academyProgress ?? []) as Array<{
      lesson_id: string;
      completed: boolean;
      watched_seconds: number;
      last_watched_at: string | null;
    }>) {
      academyProgressByLesson.set(row.lesson_id, row);
    }
  }

  const sortedAcademy = [...academyRows].sort((a, b) => {
    const courseA = courseById.get(a.course_id)!;
    const courseB = courseById.get(b.course_id)!;
    return (
      courseA.sort_order - courseB.sort_order ||
      String(courseA.created_at).localeCompare(String(courseB.created_at)) ||
      a.lesson_order - b.lesson_order ||
      String(a.created_at).localeCompare(String(b.created_at))
    );
  });

  // Legacy test attempts.
  const { data: legacyAttempts, error: legacyAttemptsError } = await client
    .from("test_attempts")
    .select("id, test_id, score, total_questions, completed_at")
    .eq("student_id", studentId)
    .eq("status", "COMPLETED")
    .order("completed_at", { ascending: false })
    .limit(50);
  throwIfError(legacyAttemptsError, "Failed to load test attempts");
  const legacyAttemptRows = (legacyAttempts ?? []) as Array<{
    id: string;
    test_id: string;
    score: number;
    total_questions: number;
    completed_at: string;
  }>;
  const testIds = Array.from(new Set(legacyAttemptRows.map((row) => row.test_id)));
  const testById = new Map<
    string,
    { title_es: string; title_fr: string; title_ar: string }
  >();
  if (testIds.length > 0) {
    const { data: tests, error: testsError } = await client
      .from("tests")
      .select("id, title_es, title_fr, title_ar")
      .in("id", testIds);
    throwIfError(testsError, "Failed to load tests");
    for (const row of (tests ?? []) as Array<{
      id: string;
      title_es: string;
      title_fr: string;
      title_ar: string;
    }>) {
      testById.set(row.id, row);
    }
  }

  // Quiz attempts.
  const { data: quizAttempts, error: quizAttemptsError } = await client
    .from("quiz_attempts")
    .select("id, quiz_id, score, total_questions, mistakes, passed, completed_at")
    .eq("student_id", studentId)
    .order("completed_at", { ascending: false })
    .limit(100);
  throwIfError(quizAttemptsError, "Failed to load quiz attempts");
  const quizAttemptRows = (quizAttempts ?? []) as Array<{
    id: string;
    quiz_id: string;
    score: number;
    total_questions: number;
    mistakes: number;
    passed: boolean;
    completed_at: string;
  }>;
  const quizIds = Array.from(new Set(quizAttemptRows.map((row) => row.quiz_id)));
  const quizById = new Map<
    string,
    { title: string; passing_score: number; lesson_id: string | null }
  >();
  if (quizIds.length > 0) {
    const { data: quizRows, error: quizRowsError } = await client
      .from("quizzes")
      .select("id, title, passing_score, lesson_id")
      .in("id", quizIds);
    throwIfError(quizRowsError, "Failed to load quizzes");
    for (const row of (quizRows ?? []) as Array<{
      id: string;
      title: string;
      passing_score: number;
      lesson_id: string | null;
    }>) {
      quizById.set(row.id, row);
    }
  }
  const quizLessonIds = Array.from(
    new Set(
      Array.from(quizById.values())
        .map((quiz) => quiz.lesson_id)
        .filter((value): value is string => isUuid(value)),
    ),
  );
  const lessonTitleById = new Map<string, string>();
  if (quizLessonIds.length > 0) {
    const { data: lessonTitles, error: lessonTitlesError } = await client
      .from("lessons")
      .select("id, title")
      .in("id", quizLessonIds);
    throwIfError(lessonTitlesError, "Failed to load lesson titles");
    for (const row of (lessonTitles ?? []) as Array<{ id: string; title: string }>) {
      lessonTitleById.set(row.id, row.title);
    }
  }

  // Simulation attempts.
  const { data: simulationAttempts, error: simulationAttemptsError } = await client
    .from("simulation_attempts")
    .select(
      "id, simulation_id, score, total_questions, mistakes, passed, duration_seconds, completed_at",
    )
    .eq("student_id", studentId)
    .order("completed_at", { ascending: false })
    .limit(100);
  throwIfError(simulationAttemptsError, "Failed to load simulation attempts");
  const simulationAttemptRows = (simulationAttempts ?? []) as Array<{
    id: string;
    simulation_id: string;
    score: number;
    total_questions: number;
    mistakes: number;
    passed: boolean;
    duration_seconds: number | null;
    completed_at: string;
  }>;
  const simulationIds = Array.from(new Set(simulationAttemptRows.map((row) => row.simulation_id)));
  const simulationById = new Map<string, { title: string; passing_score: number }>();
  if (simulationIds.length > 0) {
    const { data: simulationRows, error: simulationRowsError } = await client
      .from("simulations")
      .select("id, title, passing_score")
      .in("id", simulationIds);
    throwIfError(simulationRowsError, "Failed to load simulations");
    for (const row of (simulationRows ?? []) as Array<{
      id: string;
      title: string;
      passing_score: number;
    }>) {
      simulationById.set(row.id, row);
    }
  }

  return {
    student: mapStudent(profile, aggregates, totalLessons),
    lessons: sortedLessons.map((lesson) => {
      const module = moduleById.get(lesson.module_id)!;
      const progress = progressByLesson.get(lesson.id);
      return {
        id: lesson.id,
        slug: lesson.slug,
        titleEs: lesson.title_es,
        titleFr: lesson.title_fr,
        titleAr: lesson.title_ar,
        moduleTitleEs: module.title_es,
        moduleTitleFr: module.title_fr,
        moduleTitleAr: module.title_ar,
        status: progress?.status ?? "NOT_STARTED",
        progressPercentage: Number(progress?.progress_percentage ?? 0),
        lastAccessedAt: toIso(progress?.last_accessed_at),
        completedAt: toIso(progress?.completed_at),
      };
    }),
    academyLessons: sortedAcademy.map((lesson) => {
      const progress = academyProgressByLesson.get(lesson.id);
      return {
        id: lesson.id,
        title: lesson.title,
        courseTitle: courseById.get(lesson.course_id)!.title,
        lessonOrder: Number(lesson.lesson_order),
        durationSeconds: lesson.duration_seconds,
        isPublished: lesson.is_published === true,
        isFree: lesson.is_free === true,
        completed: progress?.completed === true,
        watchedSeconds: Number(progress?.watched_seconds ?? 0),
        lastWatchedAt: toIso(progress?.last_watched_at),
      };
    }),
    attempts: legacyAttemptRows.map((attempt) => {
      const test = testById.get(attempt.test_id);
      return {
        id: attempt.id,
        testTitleEs: test?.title_es ?? "",
        testTitleFr: test?.title_fr ?? "",
        testTitleAr: test?.title_ar ?? "",
        score: Number(attempt.score),
        totalQuestions: Number(attempt.total_questions),
        percent: percent(Number(attempt.score), Number(attempt.total_questions)),
        completedAt: toIsoRequired(attempt.completed_at),
      };
    }),
    quizAttempts: quizAttemptRows.map((attempt) => {
      const quiz = quizById.get(attempt.quiz_id);
      return {
        id: attempt.id,
        quizTitle: quiz?.title ?? "",
        lessonTitle: quiz?.lesson_id ? (lessonTitleById.get(quiz.lesson_id) ?? null) : null,
        score: Number(attempt.score),
        totalQuestions: Number(attempt.total_questions),
        mistakes: Number(attempt.mistakes),
        percent: percent(Number(attempt.score), Number(attempt.total_questions)),
        passed: attempt.passed === true,
        passingScore: Number(quiz?.passing_score ?? 0),
        completedAt: toIsoRequired(attempt.completed_at),
      };
    }),
    simulationAttempts: simulationAttemptRows.map((attempt) => {
      const simulation = simulationById.get(attempt.simulation_id);
      return {
        id: attempt.id,
        simulationTitle: simulation?.title ?? "",
        score: Number(attempt.score),
        totalQuestions: Number(attempt.total_questions),
        mistakes: Number(attempt.mistakes),
        percent: percent(Number(attempt.score), Number(attempt.total_questions)),
        passed: attempt.passed === true,
        passingScore: Number(simulation?.passing_score ?? 0),
        durationSeconds: attempt.duration_seconds,
        completedAt: toIsoRequired(attempt.completed_at),
      };
    }),
  };
}
