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

export type AdminSimulationQuestion = {
  id: string;
  prompt: string;
  questionType: "single" | "multiple";
  category: string;
  difficulty: "easy" | "medium" | "hard";
  isPublished: boolean;
  optionCount: number;
  sortOrder: number;
};

export type AdminSimulation = {
  id: string;
  title: string;
  description: string;
  questionCount: number;
  assignedCount: number;
  durationMinutes: number;
  passingScore: number;
  isPublished: boolean;
  isAvailable: boolean;
  questions: AdminSimulationQuestion[];
  createdAt: string;
  updatedAt: string;
};

export type SimulationInput = {
  title: string;
  description?: string;
  questionCount: number | string;
  durationMinutes: number | string;
  passingScore: number | string;
  isPublished?: boolean;
  isAvailable?: boolean;
};

export type AdminSimulationAttempt = {
  id: string;
  simulationId: string;
  simulationTitle: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  score: number;
  totalQuestions: number;
  mistakes: number;
  percent: number;
  passed: boolean;
  passingScore: number;
  durationSeconds: number | null;
  answersJson: string | null;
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

function validateSimulationInput(input: SimulationInput) {
  const title = clean(input?.title, 160);
  const description = clean(input?.description, 5000);
  const questionCount = integerInRange(input?.questionCount, 1, 200);
  const durationMinutes = integerInRange(input?.durationMinutes, 1, 300);
  const passingScore = integerInRange(input?.passingScore, 0, 100);

  if (
    title.length < 2 ||
    questionCount === null ||
    durationMinutes === null ||
    passingScore === null
  ) {
    return null;
  }

  return {
    title,
    description,
    questionCount,
    durationMinutes,
    passingScore,
    isPublished: input?.isPublished === true,
    isAvailable: input?.isAvailable !== false,
  };
}

async function readSimulationQuestions(simulationIds: string[]) {
  const map = new Map<string, AdminSimulationQuestion[]>();
  const ids = uniqueValidUuids(simulationIds);
  if (ids.length === 0) return map;

  const client = getServiceClient();
  const { data: linkData, error: linkError } = await client
    .from("simulation_questions")
    .select("simulation_id, question_id, sort_order")
    .in("simulation_id", ids)
    .order("sort_order", { ascending: true });
  throwIfError(linkError, "Failed to load simulation questions");

  const links = (linkData ?? []) as Array<{
    simulation_id: string;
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
  throwIfError(questionError, "Failed to load simulation question details");
  throwIfError(optionError, "Failed to count simulation question options");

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
    const list = map.get(link.simulation_id) ?? [];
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
    map.set(link.simulation_id, list);
  }
  return map;
}

type SimulationRow = {
  id: string;
  title: string;
  description: string;
  question_count: number;
  duration_minutes: number;
  passing_score: number;
  is_published: boolean;
  is_available: boolean;
  created_at: string;
  updated_at: string;
};

function mapSimulation(
  row: SimulationRow,
  questions: AdminSimulationQuestion[],
): AdminSimulation {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    questionCount: Number(row.question_count),
    assignedCount: questions.length,
    durationMinutes: Number(row.duration_minutes),
    passingScore: Number(row.passing_score),
    isPublished: row.is_published === true,
    isAvailable: row.is_available === true,
    questions,
    createdAt: toIsoRequired(row.created_at),
    updatedAt: toIsoRequired(row.updated_at),
  };
}

const SIMULATION_COLUMNS = `id, title, description, question_count, duration_minutes, passing_score,
  is_published, is_available, created_at, updated_at`;

export async function listAdminSimulations(): Promise<AdminSimulation[]> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const { data, error } = await getServiceClient()
    .from("simulations")
    .select(SIMULATION_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(300);
  throwIfError(error, "Failed to load simulations");

  const rows = (data ?? []) as SimulationRow[];
  const questionsMap = await readSimulationQuestions(rows.map((row) => row.id));
  return rows.map((row) => mapSimulation(row, questionsMap.get(row.id) ?? []));
}

export async function getAdminSimulation(
  simulationId: string,
): Promise<AdminSimulation | null> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  if (!isSafeRecordId(simulationId)) return null;
  const { data, error } = await getServiceClient()
    .from("simulations")
    .select(SIMULATION_COLUMNS)
    .eq("id", simulationId)
    .maybeSingle();
  throwIfError(error, "Failed to load simulation");
  if (!data) return null;
  const row = data as SimulationRow;
  const questionsMap = await readSimulationQuestions([simulationId]);
  return mapSimulation(row, questionsMap.get(simulationId) ?? []);
}

export async function createSimulation(
  input: SimulationInput,
): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  const data = validateSimulationInput(input);
  if (!data) return { ok: false, error: "validation" };
  const id = randomUUID();
  const now = new Date().toISOString();
  try {
    const { error } = await getServiceClient().from("simulations").insert({
      id,
      title: data.title,
      description: data.description,
      question_count: data.questionCount,
      duration_minutes: data.durationMinutes,
      passing_score: data.passingScore,
      is_published: data.isPublished,
      is_available: data.isAvailable,
      created_at: now,
      updated_at: now,
    });
    throwIfError(error, "Failed to create simulation");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.simulationCreated, "simulation", id);
    return { ok: true, id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateSimulation(
  simulationId: string,
  input: SimulationInput,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(simulationId)) return { ok: false, error: "notFound" };
  const data = validateSimulationInput(input);
  if (!data) return { ok: false, error: "validation" };
  const client = getServiceClient();
  try {
    const { data: existing, error: existingError } = await client
      .from("simulations")
      .select("id")
      .eq("id", simulationId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load simulation");
    if (!existing) return { ok: false, error: "notFound" };

    const { error } = await client
      .from("simulations")
      .update({
        title: data.title,
        description: data.description,
        question_count: data.questionCount,
        duration_minutes: data.durationMinutes,
        passing_score: data.passingScore,
        is_published: data.isPublished,
        is_available: data.isAvailable,
        updated_at: new Date().toISOString(),
      })
      .eq("id", simulationId);
    throwIfError(error, "Failed to update simulation");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.simulationUpdated, "simulation", simulationId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function setSimulationState(
  simulationId: string,
  input: { isPublished?: boolean; isAvailable?: boolean },
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(simulationId)) return { ok: false, error: "notFound" };
  const client = getServiceClient();

  try {
    const { data: rowData, error: rowError } = await client
      .from("simulations")
      .select("id, is_published, is_available")
      .eq("id", simulationId)
      .maybeSingle();
    throwIfError(rowError, "Failed to load simulation");
    if (!rowData) return { ok: false, error: "notFound" };
    const row = rowData as { id: string; is_published: boolean; is_available: boolean };

    const nextPublished =
      input.isPublished === undefined ? row.is_published === true : input.isPublished === true;
    const nextAvailable =
      input.isAvailable === undefined ? row.is_available === true : input.isAvailable === true;

    if (nextPublished) {
      const { count, error: countError } = await client
        .from("simulation_questions")
        .select("question_id", { count: "exact", head: true })
        .eq("simulation_id", simulationId);
      throwIfError(countError, "Failed to count simulation questions");
      if (Number(count ?? 0) === 0) return { ok: false, error: "validation" };
    }

    const { error } = await client
      .from("simulations")
      .update({
        is_published: nextPublished,
        is_available: nextAvailable,
        updated_at: new Date().toISOString(),
      })
      .eq("id", simulationId);
    throwIfError(error, "Failed to update simulation state");

    await writeAuditLog(
      admin.id,
      input.isPublished !== undefined
        ? nextPublished
          ? AUDIT_ACTIONS.simulationPublished
          : AUDIT_ACTIONS.simulationUnpublished
        : AUDIT_ACTIONS.simulationAvailabilityChanged,
      "simulation",
      simulationId,
      { isPublished: nextPublished, isAvailable: nextAvailable },
    );
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function deleteSimulation(simulationId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(simulationId)) return { ok: false, error: "notFound" };
  try {
    const { data, error } = await getServiceClient()
      .from("simulations")
      .delete()
      .eq("id", simulationId)
      .select("id");
    throwIfError(error, "Failed to delete simulation");
    if (!data || data.length === 0) return { ok: false, error: "notFound" };
    await writeAuditLog(admin.id, AUDIT_ACTIONS.simulationDeleted, "simulation", simulationId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function setSimulationQuestions(
  simulationId: string,
  questionIds: string[],
): Promise<MutationResult<{ count: number }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(simulationId)) return { ok: false, error: "notFound" };
  if (!Array.isArray(questionIds)) return { ok: false, error: "validation" };
  const ids = Array.from(new Set(questionIds.map(String)));
  if (ids.length > 200 || !ids.every(isSafeRecordId)) {
    return { ok: false, error: "validation" };
  }

  const client = getServiceClient();
  try {
    const { data: simulation, error: simulationError } = await client
      .from("simulations")
      .select("id")
      .eq("id", simulationId)
      .maybeSingle();
    throwIfError(simulationError, "Failed to load simulation");
    if (!simulation) return { ok: false, error: "notFound" };

    if (ids.length > 0) {
      const { data: found, error: foundError } = await client
        .from("questions")
        .select("id")
        .in("id", ids);
      throwIfError(foundError, "Failed to verify questions");
      const foundIds = new Set(((found ?? []) as Array<{ id: string }>).map((row) => row.id));
      if (ids.some((id) => !foundIds.has(id))) return { ok: false, error: "notFound" };
    }

    const { error: deleteError } = await client
      .from("simulation_questions")
      .delete()
      .eq("simulation_id", simulationId);
    throwIfError(deleteError, "Failed to replace simulation questions");

    if (ids.length > 0) {
      const { error: insertError } = await client.from("simulation_questions").insert(
        ids.map((questionId, index) => ({
          simulation_id: simulationId,
          question_id: questionId,
          sort_order: index,
        })),
      );
      throwIfError(insertError, "Failed to save simulation questions");
    }

    const { error: updateError } = await client
      .from("simulations")
      .update({
        question_count: Math.max(1, ids.length),
        updated_at: new Date().toISOString(),
      })
      .eq("id", simulationId);
    throwIfError(updateError, "Failed to update simulation question count");

    await writeAuditLog(
      admin.id,
      AUDIT_ACTIONS.simulationQuestionsUpdated,
      "simulation",
      simulationId,
      { count: ids.length },
    );
    return { ok: true, count: ids.length };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

function serializeAnswersJson(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

export async function listAdminSimulationAttempts(filters?: {
  studentId?: string;
  simulationId?: string;
  limit?: number;
}): Promise<AdminSimulationAttempt[]> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const client = getServiceClient();

  const limit =
    typeof filters?.limit === "number" && Number.isInteger(filters.limit)
      ? Math.min(500, Math.max(1, filters.limit))
      : 200;

  let query = client
    .from("simulation_attempts")
    .select(
      `id, simulation_id, student_id, score, total_questions, mistakes, passed,
       duration_seconds, answers_json, completed_at`,
    )
    .order("completed_at", { ascending: false })
    .limit(limit);
  if (filters?.studentId && isUuid(filters.studentId)) {
    query = query.eq("student_id", filters.studentId);
  }
  if (filters?.simulationId && isUuid(filters.simulationId)) {
    query = query.eq("simulation_id", filters.simulationId);
  }
  const { data, error } = await query;
  throwIfError(error, "Failed to load simulation attempts");

  const rows = (data ?? []) as Array<{
    id: string;
    simulation_id: string;
    student_id: string;
    score: number;
    total_questions: number;
    mistakes: number;
    passed: boolean;
    duration_seconds: number | null;
    answers_json: unknown;
    completed_at: string;
  }>;
  if (rows.length === 0) return [];

  const simulationIds = uniqueValidUuids(rows.map((row) => row.simulation_id));
  const studentIds = uniqueValidUuids(rows.map((row) => row.student_id));

  const [simulationResult, studentResult] = await Promise.all([
    simulationIds.length > 0
      ? client.from("simulations").select("id, title, passing_score").in("id", simulationIds)
      : Promise.resolve({ data: [], error: null }),
    studentIds.length > 0
      ? client
          .from("student_profiles")
          .select("id, full_name, email")
          .in("id", studentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfError(simulationResult.error, "Failed to load simulation attempt simulations");
  throwIfError(studentResult.error, "Failed to load simulation attempt students");

  const simulationById = new Map(
    (
      (simulationResult.data ?? []) as Array<{
        id: string;
        title: string;
        passing_score: number;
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

  return rows
    .map((row) => {
      const simulation = simulationById.get(row.simulation_id);
      const student = studentById.get(row.student_id);
      if (!simulation || !student) return null;
      return {
        id: row.id,
        simulationId: row.simulation_id,
        simulationTitle: simulation.title,
        studentId: row.student_id,
        studentName: student.full_name,
        studentEmail: student.email,
        score: Number(row.score),
        totalQuestions: Number(row.total_questions),
        mistakes: Number(row.mistakes),
        percent:
          Number(row.total_questions) > 0
            ? Math.round((Number(row.score) / Number(row.total_questions)) * 100)
            : 0,
        passed: row.passed === true,
        passingScore: Number(simulation.passing_score),
        durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
        answersJson: serializeAnswersJson(row.answers_json),
        completedAt: toIsoRequired(row.completed_at),
      } satisfies AdminSimulationAttempt;
    })
    .filter((row): row is AdminSimulationAttempt => row !== null);
}

/** Full simulation + options for admin preview (correct answers included). */
export async function getAdminSimulationPreview(simulationId: string): Promise<{
  simulation: AdminSimulation;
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
  const simulation = await getAdminSimulation(simulationId);
  if (!simulation) return null;

  const client = getServiceClient();
  const { data: linkData, error: linkError } = await client
    .from("simulation_questions")
    .select("question_id, sort_order")
    .eq("simulation_id", simulationId)
    .order("sort_order", { ascending: true });
  throwIfError(linkError, "Failed to load simulation questions");

  const links = (linkData ?? []) as Array<{ question_id: string; sort_order: number }>;
  if (links.length === 0) return { simulation, questions: [] };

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
  throwIfError(questionError, "Failed to load simulation question details");
  throwIfError(optionError, "Failed to load simulation question options");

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

  return { simulation, questions };
}
