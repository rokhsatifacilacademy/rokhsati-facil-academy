import "server-only";

import { getActiveAdmin } from "@/lib/auth/guards";
import { getAdminStats, type AdminStats } from "@/lib/data/admin";
import { listRecentAuditLogs, type AuditLogEntry } from "@/lib/data/audit";
import { getServiceClient, throwIfError, toIsoRequired } from "@/lib/supabase/data";

export type RecentExam = {
  id: string;
  kind: "quiz" | "simulation" | "legacy";
  studentId: string;
  studentName: string;
  title: string;
  score: number;
  totalQuestions: number;
  mistakes: number | null;
  percent: number;
  passed: boolean | null;
  completedAt: string;
};

export type RecentLesson = {
  id: string;
  title: string;
  courseTitle: string;
  isPublished: boolean;
  isFree: boolean;
  hasVideo: boolean;
  updatedAt: string;
};

export type AdminOverview = {
  stats: AdminStats;
  averageProgress: number;
  registrationChart: Array<{ month: string; count: number }>;
  recentRegistrations: Array<{
    id: string;
    fullName: string;
    email: string;
    status: string;
    createdAt: string;
  }>;
  recentExams: RecentExam[];
  recentLessons: RecentLesson[];
  recentActivity: AuditLogEntry[];
};

function monthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function lastSixMonths(now = new Date()) {
  const months: string[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    months.push(monthKey(date));
  }
  return months;
}

export async function listRecentStudentRegistrations(limit = 6): Promise<Array<{
  id: string;
  fullName: string;
  email: string;
  status: string;
  createdAt: string;
}>> {
  const client = getServiceClient();
  const { data, error } = await client
    .from("student_profiles")
    .select("id, full_name, email, status, created_at")
    .eq("role", "student")
    .order("created_at", { ascending: false })
    .limit(limit);
  throwIfError(error, "Failed to load recent registrations");
  return ((data ?? []) as Array<{
    id: string;
    full_name: string;
    email: string;
    status: string;
    created_at: string;
  }>).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    status: row.status,
    createdAt: toIsoRequired(row.created_at),
  }));
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const admin = await getActiveAdmin();
  if (!admin) {
    throw new Error("Unauthorized");
  }

  const client = getServiceClient();
  const [stats, recentRegistrations, activity] = await Promise.all([
    getAdminStats(),
    listRecentStudentRegistrations(6),
    listRecentAuditLogs(10),
  ]);

  // Registration chart: last six calendar months.
  const months = lastSixMonths();
  const chartCounts = new Map(months.map((month) => [month, 0]));
  const { data: registrationRows, error: registrationsError } = await client
    .from("student_profiles")
    .select("created_at")
    .eq("role", "student")
    .gte("created_at", `${months[0]}-01T00:00:00.000Z`);
  throwIfError(registrationsError, "Failed to load registrations");
  for (const row of (registrationRows ?? []) as Array<{ created_at: string }>) {
    const key = toIsoRequired(row.created_at).slice(0, 7);
    if (chartCounts.has(key)) {
      chartCounts.set(key, (chartCounts.get(key) ?? 0) + 1);
    }
  }
  const registrationChart = months.map((month) => ({
    month,
    count: chartCounts.get(month) ?? 0,
  }));

  // Average progress across active students on published academy lessons.
  const totalLessons = stats.totalAcademyLessons;
  let averageProgress = 0;
  if (totalLessons > 0) {
    const { data: activeStudents, error: activeError } = await client
      .from("student_profiles")
      .select("id")
      .eq("role", "student")
      .eq("status", "active");
    throwIfError(activeError, "Failed to load active students");
    const activeIds = ((activeStudents ?? []) as Array<{ id: string }>).map((row) => row.id);

    if (activeIds.length > 0) {
      const { data: courses, error: coursesError } = await client
        .from("courses")
        .select("id")
        .eq("is_published", true);
      throwIfError(coursesError, "Failed to load courses");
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

      const completedByStudent = new Map<string, number>();
      if (publishedLessonIds.length > 0) {
        const { data: progress, error: progressError } = await client
          .from("lesson_progress")
          .select("student_id")
          .eq("completed", true)
          .in("student_id", activeIds)
          .in("lesson_id", publishedLessonIds);
        throwIfError(progressError, "Failed to load lesson progress");
        for (const row of (progress ?? []) as Array<{ student_id: string }>) {
          completedByStudent.set(
            row.student_id,
            (completedByStudent.get(row.student_id) ?? 0) + 1,
          );
        }
      }

      const sumPercent = activeIds.reduce(
        (sum, id) =>
          sum + Math.min(100, ((completedByStudent.get(id) ?? 0) / totalLessons) * 100),
        0,
      );
      averageProgress = Math.round(sumPercent / activeIds.length);
    }
  }

  const [
    { data: quizExams, error: quizError },
    { data: simulationExams, error: simulationError },
    { data: legacyExams, error: legacyError },
    { data: lessonRows, error: lessonsError },
  ] = await Promise.all([
    client
      .from("quiz_attempts")
      .select(
        "id, student_id, quiz_id, score, total_questions, mistakes, passed, completed_at, quizzes(title)",
      )
      .order("completed_at", { ascending: false })
      .limit(8),
    client
      .from("simulation_attempts")
      .select(
        "id, student_id, simulation_id, score, total_questions, mistakes, passed, completed_at, simulations(title)",
      )
      .order("completed_at", { ascending: false })
      .limit(8),
    client
      .from("test_attempts")
      .select(
        "id, student_id, test_id, score, total_questions, completed_at, tests(title_es)",
      )
      .eq("status", "COMPLETED")
      .order("completed_at", { ascending: false })
      .limit(8),
    client
      .from("lessons")
      .select("id, title, course_id, is_published, is_free, video_upload_status, updated_at, courses(title)")
      .order("updated_at", { ascending: false })
      .limit(6),
  ]);

  throwIfError(quizError, "Failed to load quiz attempts");
  throwIfError(simulationError, "Failed to load simulation attempts");
  throwIfError(legacyError, "Failed to load test attempts");
  throwIfError(lessonsError, "Failed to load lessons");

  const studentIds = new Set<string>();
  const quizRows = (quizExams ?? []) as Array<{
    id: string;
    student_id: string;
    score: number;
    total_questions: number;
    mistakes: number;
    passed: boolean;
    completed_at: string;
    quizzes: { title: string } | { title: string }[] | null;
  }>;
  const simulationRows = (simulationExams ?? []) as Array<{
    id: string;
    student_id: string;
    score: number;
    total_questions: number;
    mistakes: number;
    passed: boolean;
    completed_at: string;
    simulations: { title: string } | { title: string }[] | null;
  }>;
  const legacyRows = (legacyExams ?? []) as Array<{
    id: string;
    student_id: string;
    score: number;
    total_questions: number;
    completed_at: string;
    tests: { title_es: string } | { title_es: string }[] | null;
  }>;
  for (const row of quizRows) studentIds.add(row.student_id);
  for (const row of simulationRows) studentIds.add(row.student_id);
  for (const row of legacyRows) studentIds.add(row.student_id);

  const studentNames = new Map<string, string>();
  if (studentIds.size > 0) {
    const { data: profiles, error: profilesError } = await client
      .from("student_profiles")
      .select("id, full_name")
      .in("id", Array.from(studentIds));
    throwIfError(profilesError, "Failed to load student names");
    for (const row of (profiles ?? []) as Array<{ id: string; full_name: string }>) {
      studentNames.set(row.id, row.full_name);
    }
  }

  const firstRelation = <T>(value: T | T[] | null): T | null =>
    Array.isArray(value) ? (value[0] ?? null) : value;

  const recentExams: RecentExam[] = [
    ...quizRows.map((row) => {
      const quiz = firstRelation(row.quizzes);
      return {
        id: row.id,
        kind: "quiz" as const,
        studentId: row.student_id,
        studentName: studentNames.get(row.student_id) ?? "",
        title: quiz?.title ?? "",
        score: Number(row.score),
        totalQuestions: Number(row.total_questions),
        mistakes: Number(row.mistakes),
        percent: Math.round(
          (Number(row.score) / Math.max(1, Number(row.total_questions))) * 100,
        ),
        passed: row.passed === true,
        completedAt: toIsoRequired(row.completed_at),
      };
    }),
    ...simulationRows.map((row) => {
      const simulation = firstRelation(row.simulations);
      return {
        id: row.id,
        kind: "simulation" as const,
        studentId: row.student_id,
        studentName: studentNames.get(row.student_id) ?? "",
        title: simulation?.title ?? "",
        score: Number(row.score),
        totalQuestions: Number(row.total_questions),
        mistakes: Number(row.mistakes),
        percent: Math.round(
          (Number(row.score) / Math.max(1, Number(row.total_questions))) * 100,
        ),
        passed: row.passed === true,
        completedAt: toIsoRequired(row.completed_at),
      };
    }),
    ...legacyRows.map((row) => {
      const test = firstRelation(row.tests);
      return {
        id: row.id,
        kind: "legacy" as const,
        studentId: row.student_id,
        studentName: studentNames.get(row.student_id) ?? "",
        title: test?.title_es ?? "",
        score: Number(row.score),
        totalQuestions: Number(row.total_questions),
        mistakes: Math.max(0, Number(row.total_questions) - Number(row.score)),
        percent: Math.round(
          (Number(row.score) / Math.max(1, Number(row.total_questions))) * 100,
        ),
        passed: null,
        completedAt: toIsoRequired(row.completed_at),
      };
    }),
  ]
    .sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1))
    .slice(0, 8);

  const recentLessons: RecentLesson[] = (
    (lessonRows ?? []) as Array<{
      id: string;
      title: string;
      is_published: boolean;
      is_free: boolean;
      video_upload_status: string;
      updated_at: string;
      courses: { title: string } | { title: string }[] | null;
    }>
  ).map((row) => ({
    id: row.id,
    title: row.title,
    courseTitle: firstRelation(row.courses)?.title ?? "",
    isPublished: row.is_published === true,
    isFree: row.is_free === true,
    hasVideo: row.video_upload_status === "ready",
    updatedAt: toIsoRequired(row.updated_at),
  }));

  return {
    stats,
    averageProgress,
    registrationChart,
    recentRegistrations,
    recentExams,
    recentLessons,
    recentActivity: activity,
  };
}
