import "server-only";

import { getActiveAdmin } from "@/lib/auth/guards";
import {
  getAdminStudentDetail,
  listAdminStudents,
  type AdminStudentDetail,
} from "@/lib/data/admin";
import { listAdminQuizAttempts, type AdminQuizAttempt } from "@/lib/data/quizzes";
import {
  listAdminSimulationAttempts,
  type AdminSimulationAttempt,
} from "@/lib/data/simulations";
import { getServiceClient, throwIfError, toIso } from "@/lib/supabase/data";

export type StudentResultRow = {
  studentId: string;
  fullName: string;
  email: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "INACTIVE";
  completedLessons: number;
  totalLessons: number;
  overallPercent: number;
  quizAttempts: number;
  quizBestPercent: number | null;
  simulationAttempts: number;
  simulationBestPercent: number | null;
  totalMistakes: number;
  lastActivityAt: string | null;
};

export type AssessmentAttemptRow = {
  id: string;
  kind: "quiz" | "simulation";
  studentId: string;
  studentName: string;
  title: string;
  lessonTitle: string | null;
  score: number;
  totalQuestions: number;
  mistakes: number;
  percent: number;
  passed: boolean;
  passingScore: number;
  durationSeconds: number | null;
  completedAt: string;
};

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

function maxDate(values: Array<string | null | undefined>): string | null {
  const valid = values.filter((value): value is string => typeof value === "string" && value.length > 0);
  if (valid.length === 0) return null;
  return valid.reduce((latest, current) => (current > latest ? current : latest));
}

type AttemptSummaryRow = {
  student_id: string;
  score: number;
  total_questions: number;
  mistakes: number;
  completed_at: string;
};

type AttemptSummary = {
  attempts: number;
  bestPercent: number | null;
  mistakes: number;
  lastCompletedAt: string | null;
};

function summarizeAttempts(rows: AttemptSummaryRow[]): Map<string, AttemptSummary> {
  const result = new Map<string, AttemptSummary>();
  for (const row of rows) {
    const current = result.get(row.student_id) ?? {
      attempts: 0,
      bestPercent: null,
      mistakes: 0,
      lastCompletedAt: null,
    };
    current.attempts += 1;
    current.mistakes += Number(row.mistakes ?? 0);
    const total = Number(row.total_questions);
    if (total > 0) {
      const value = (Number(row.score) * 100) / total;
      current.bestPercent =
        current.bestPercent === null ? value : Math.max(current.bestPercent, value);
    }
    const completedAt = toIso(row.completed_at);
    if (completedAt && (!current.lastCompletedAt || completedAt > current.lastCompletedAt)) {
      current.lastCompletedAt = completedAt;
    }
    result.set(row.student_id, current);
  }
  return result;
}

export async function listStudentResults(filters?: {
  query?: string;
}): Promise<{ rows: StudentResultRow[]; totals: { students: number; attempts: number; mistakes: number } }> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");

  const { students } = await listAdminStudents({ query: filters?.query ?? "" });
  const client = getServiceClient();

  const [
    { data: quizRows, error: quizError },
    { data: simulationRows, error: simulationError },
    { data: progressRows, error: progressError },
  ] = await Promise.all([
    client
      .from("quiz_attempts")
      .select("student_id, score, total_questions, mistakes, completed_at"),
    client
      .from("simulation_attempts")
      .select("student_id, score, total_questions, mistakes, completed_at"),
    client
      .from("lesson_progress")
      .select("student_id, last_watched_at")
      .order("last_watched_at", { ascending: false })
      .limit(1000),
  ]);
  throwIfError(quizError, "Failed to load quiz attempts");
  throwIfError(simulationError, "Failed to load simulation attempts");
  throwIfError(progressError, "Failed to load lesson progress");

  const quizByStudent = summarizeAttempts((quizRows ?? []) as AttemptSummaryRow[]);
  const simulationByStudent = summarizeAttempts((simulationRows ?? []) as AttemptSummaryRow[]);
  const progressByStudent = new Map<string, string | null>();
  for (const row of (progressRows ?? []) as Array<{
    student_id: string;
    last_watched_at: string | null;
  }>) {
    const iso = toIso(row.last_watched_at);
    const existing = progressByStudent.get(row.student_id) ?? null;
    if (iso && (!existing || iso > existing)) {
      progressByStudent.set(row.student_id, iso);
    }
  }

  const rows: StudentResultRow[] = students.map((student) => {
    const quiz = quizByStudent.get(student.id);
    const simulation = simulationByStudent.get(student.id);
    const progress = progressByStudent.get(student.id);
    return {
      studentId: student.id,
      fullName: student.fullName,
      email: student.email,
      status: student.status,
      completedLessons: student.completedLessons,
      totalLessons: student.totalLessons,
      overallPercent: student.progressPercent,
      quizAttempts: Number(quiz?.attempts ?? 0),
      quizBestPercent: quiz?.bestPercent === null || quiz?.bestPercent === undefined ? null : Math.round(quiz.bestPercent),
      simulationAttempts: Number(simulation?.attempts ?? 0),
      simulationBestPercent:
        simulation?.bestPercent === null || simulation?.bestPercent === undefined
          ? null
          : Math.round(simulation.bestPercent),
      totalMistakes: Number(quiz?.mistakes ?? 0) + Number(simulation?.mistakes ?? 0),
      lastActivityAt: maxDate([
        quiz?.lastCompletedAt,
        simulation?.lastCompletedAt,
        progress,
        student.lastLoginAt,
      ]),
    };
  });

  const sorted = rows.sort((a, b) => {
    const aTime = a.lastActivityAt ?? "";
    const bTime = b.lastActivityAt ?? "";
    return aTime < bTime ? 1 : aTime > bTime ? -1 : 0;
  });

  return {
    rows: sorted,
    totals: {
      students: sorted.length,
      attempts: sorted.reduce((sum, row) => sum + row.quizAttempts + row.simulationAttempts, 0),
      mistakes: sorted.reduce((sum, row) => sum + row.totalMistakes, 0),
    },
  };
}

export async function listRecentAssessmentAttempts(options?: {
  kind?: "quiz" | "simulation";
  limit?: number;
}): Promise<AssessmentAttemptRow[]> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const limit = Math.min(200, Math.max(1, options?.limit ?? 50));

  const [quizzes, simulations] = await Promise.all([
    options?.kind === "simulation" ? Promise.resolve<AdminQuizAttempt[]>([]) : listAdminQuizAttempts({ limit }),
    options?.kind === "quiz"
      ? Promise.resolve<AdminSimulationAttempt[]>([])
      : listAdminSimulationAttempts({ limit }),
  ]);

  const combined: AssessmentAttemptRow[] = [
    ...quizzes.map((attempt) => ({
      id: attempt.id,
      kind: "quiz" as const,
      studentId: attempt.studentId,
      studentName: attempt.studentName,
      title: attempt.quizTitle,
      lessonTitle: attempt.lessonTitle,
      score: attempt.score,
      totalQuestions: attempt.totalQuestions,
      mistakes: attempt.mistakes,
      percent: attempt.percent,
      passed: attempt.passed,
      passingScore: attempt.passingScore,
      durationSeconds: null,
      completedAt: attempt.completedAt,
    })),
    ...simulations.map((attempt) => ({
      id: attempt.id,
      kind: "simulation" as const,
      studentId: attempt.studentId,
      studentName: attempt.studentName,
      title: attempt.simulationTitle,
      lessonTitle: null,
      score: attempt.score,
      totalQuestions: attempt.totalQuestions,
      mistakes: attempt.mistakes,
      percent: attempt.percent,
      passed: attempt.passed,
      passingScore: attempt.passingScore,
      durationSeconds: attempt.durationSeconds,
      completedAt: attempt.completedAt,
    })),
  ];

  return combined.sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1)).slice(0, limit);
}

export type StudentPerformanceReport = {
  detail: AdminStudentDetail;
  quizAttempts: AdminQuizAttempt[];
  simulationAttempts: AdminSimulationAttempt[];
  categoryBreakdown: Array<{
    category: string;
    attempts: number;
    mistakes: number;
    percent: number;
  }>;
};

/** Per-student report used by `/admin/results/[studentId]`. */
export async function getStudentPerformanceReport(
  studentId: string,
): Promise<StudentPerformanceReport | null> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");

  const detail = await getAdminStudentDetail(studentId);
  if (!detail) return null;

  const [quizAttempts, simulationAttempts] = await Promise.all([
    listAdminQuizAttempts({ studentId, limit: 200 }),
    listAdminSimulationAttempts({ studentId, limit: 200 }),
  ]);

  // Category breakdown from wrong/correct answers stored in simulation
  // `answers_json` snapshots (does not include questions the student skipped).
  const categoryStats = new Map<string, { correct: number; total: number }>();
  const client = getServiceClient();

  const parsedByAttempt: Array<Array<Record<string, unknown>>> = [];
  const questionIdSet = new Set<string>();
  for (const attempt of simulationAttempts) {
    if (!attempt.answersJson) continue;
    let parsed: unknown = attempt.answersJson;
    if (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        continue;
      }
    }
    const answers = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { answers?: unknown }).answers)
        ? (parsed as { answers: unknown[] }).answers
        : [];
    const entries: Array<Record<string, unknown>> = [];
    for (const raw of answers) {
      if (!raw || typeof raw !== "object") continue;
      const entry = raw as Record<string, unknown>;
      if (typeof entry.questionId === "string" && entry.questionId) {
        questionIdSet.add(entry.questionId);
      }
      entries.push(entry);
    }
    parsedByAttempt.push(entries);
  }

  const categoryByQuestion = new Map<string, string>();
  if (questionIdSet.size > 0) {
    const { data: questions, error: questionsError } = await client
      .from("questions")
      .select("id, category")
      .in("id", Array.from(questionIdSet));
    throwIfError(questionsError, "Failed to load question categories");
    for (const row of (questions ?? []) as Array<{ id: string; category: string | null }>) {
      categoryByQuestion.set(row.id, row.category?.trim() || "—");
    }
  }

  for (const entries of parsedByAttempt) {
    for (const entry of entries) {
      const questionId = typeof entry.questionId === "string" ? entry.questionId : "";
      if (!questionId) continue;
      const category = categoryByQuestion.get(questionId) ?? "—";
      const isCorrect = entry.isCorrect === true || entry.correct === true;
      const stat = categoryStats.get(category) ?? { correct: 0, total: 0 };
      stat.total += 1;
      if (isCorrect) stat.correct += 1;
      categoryStats.set(category, stat);
    }
  }

  const categoryBreakdown = [...categoryStats.entries()]
    .map(([category, stat]) => ({
      category,
      attempts: stat.total,
      mistakes: stat.total - stat.correct,
      percent: percent(stat.correct, stat.total),
    }))
    .sort((a, b) => b.attempts - a.attempts)
    .slice(0, 20);

  return { detail, quizAttempts, simulationAttempts, categoryBreakdown };
}
