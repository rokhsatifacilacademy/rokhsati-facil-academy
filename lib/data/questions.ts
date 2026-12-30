import "server-only";

import { randomUUID } from "node:crypto";

import { getActiveAdmin } from "@/lib/auth/guards";
import { AUDIT_ACTIONS, writeAuditLog } from "@/lib/data/audit";
import { isSafeRecordId, type MutationResult } from "@/lib/data/academy";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import {
  getServiceClient,
  isUuid,
  throwIfError,
  toIsoRequired,
  uniqueValidUuids,
} from "@/lib/supabase/data";
import { deleteStorageObjects } from "@/lib/supabase/storage";

export type QuestionDifficulty = "easy" | "medium" | "hard";
export type QuestionType = "single" | "multiple";

export type AdminQuestionOption = {
  id: string;
  text: string;
  isCorrect: boolean;
  sortOrder: number;
};

export type AdminQuestion = {
  id: string;
  lessonId: string | null;
  lessonTitle: string | null;
  videoId: string | null;
  videoTitle: string | null;
  questionType: QuestionType;
  prompt: string;
  explanationDarija: string;
  explanationSpanish: string;
  category: string;
  difficulty: QuestionDifficulty;
  imagePath: string | null;
  imageUrl: string | null;
  correctionVideoUrl: string | null;
  isPublished: boolean;
  options: AdminQuestionOption[];
  createdAt: string;
  updatedAt: string;
};

export type QuestionOptionInput = { text: string; isCorrect: boolean };

export type QuestionInput = {
  lessonId?: string | null;
  videoId?: string | null;
  questionType?: string;
  prompt: string;
  explanationDarija?: string;
  explanationSpanish?: string;
  category?: string;
  difficulty?: string;
  isPublished?: boolean;
  imagePath?: string | null;
  options: QuestionOptionInput[];
};

export type QuestionBulkResult =
  | { ok: true; imported: number; skipped: number }
  | { ok: false; error: "unauthorized" | "validation" | "unexpected" };

const DIFFICULTIES: QuestionDifficulty[] = ["easy", "medium", "hard"];

function clean(value: unknown, max: number) {
  return typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, max)
    : "";
}

function isSafeImageValue(value: string) {
  if (!value) return true;
  if (/^https:\/\/[^\s]+$/i.test(value) && value.length <= 900) return true;
  return (
    /^question-images\/[A-Za-z0-9._-]+$/.test(value) && !value.includes("..") && value.length <= 200
  );
}

export function questionImageUrl(questionId: string, imagePath: string | null) {
  if (!imagePath) return null;
  if (/^https:\/\//i.test(imagePath)) return imagePath;
  return `/api/questions/${encodeURIComponent(questionId)}/image`;
}

function validateQuestionInput(input: QuestionInput) {
  const prompt = clean(input?.prompt, 1000);
  const explanationDarija = clean(input?.explanationDarija, 2000);
  const explanationSpanish = clean(input?.explanationSpanish, 2000);
  const category = clean(input?.category, 80);
  const questionType: QuestionType = input?.questionType === "multiple" ? "multiple" : "single";
  const difficulty: QuestionDifficulty = DIFFICULTIES.includes(
    input?.difficulty as QuestionDifficulty,
  )
    ? (input.difficulty as QuestionDifficulty)
    : "medium";
  const rawLesson = input?.lessonId;
  const lessonId =
    rawLesson === undefined || rawLesson === null || rawLesson === ""
      ? null
      : isSafeRecordId(rawLesson)
        ? rawLesson
        : ("invalid" as const);
  const rawVideo = input?.videoId;
  const videoId =
    rawVideo === undefined || rawVideo === null || rawVideo === ""
      ? null
      : isSafeRecordId(rawVideo)
        ? rawVideo
        : ("invalid" as const);
  const imagePath = clean(input?.imagePath, 900);
  const isPublished = input?.isPublished === true;

  if (
    prompt.length < 2 ||
    lessonId === "invalid" ||
    videoId === "invalid" ||
    (lessonId === null && videoId === null) ||
    !isSafeImageValue(imagePath) ||
    !Array.isArray(input?.options)
  ) {
    return null;
  }

  const options = input.options
    .map((option) => ({
      text: clean(option?.text, 500),
      isCorrect: option?.isCorrect === true,
    }))
    .filter((option) => option.text.length > 0);

  if (options.length < 2 || options.length > 8) return null;
  const correctCount = options.filter((option) => option.isCorrect).length;
  if (questionType === "single" && correctCount !== 1) return null;
  if (questionType === "multiple" && correctCount < 1) return null;

  return {
    prompt,
    explanationDarija,
    explanationSpanish,
    category,
    questionType,
    difficulty,
    lessonId,
    videoId,
    imagePath: imagePath || null,
    isPublished,
    options,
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

async function readOptions(questionIds: string[]) {
  const map = new Map<string, AdminQuestionOption[]>();
  const ids = uniqueValidUuids(questionIds);
  if (ids.length === 0) return map;
  const { data, error } = await getServiceClient()
    .from("question_options")
    .select("id, question_id, text, is_correct, sort_order")
    .in("question_id", ids)
    .order("sort_order", { ascending: true });
  throwIfError(error, "Failed to load question options");
  for (const row of (data ?? []) as Array<{
    id: string;
    question_id: string;
    text: string;
    is_correct: boolean;
    sort_order: number;
  }>) {
    const list = map.get(row.question_id) ?? [];
    list.push({
      id: row.id,
      text: row.text,
      isCorrect: row.is_correct === true,
      sortOrder: Number(row.sort_order),
    });
    map.set(row.question_id, list);
  }
  return map;
}

type QuestionRow = {
  id: string;
  lesson_id: string | null;
  video_id: string | null;
  lessons?: { title: string } | { title: string }[] | null;
  videos?: { title: string } | { title: string }[] | null;
  question_type: QuestionType;
  prompt: string;
  explanation_darija: string;
  explanation_spanish: string;
  category: string;
  difficulty: QuestionDifficulty;
  image_path: string | null;
  correction_video_path: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
};

const QUESTION_SELECT = `id, lesson_id, video_id, lessons(title), videos(title), question_type, prompt,
  explanation_darija, explanation_spanish, category, difficulty,
  image_path, correction_video_path, is_published, created_at, updated_at`;

function lessonTitleOf(row: QuestionRow): string | null {
  const relation = Array.isArray(row.lessons) ? row.lessons[0] : row.lessons;
  return relation?.title ?? null;
}

function videoTitleOf(row: QuestionRow): string | null {
  const relation = Array.isArray(row.videos) ? row.videos[0] : row.videos;
  return relation?.title ?? null;
}

function mapQuestion(row: QuestionRow, options: AdminQuestionOption[]): AdminQuestion {
  return {
    id: row.id,
    lessonId: row.lesson_id,
    lessonTitle: lessonTitleOf(row),
    videoId: row.video_id ?? null,
    videoTitle: videoTitleOf(row),
    questionType: row.question_type,
    prompt: row.prompt,
    explanationDarija: row.explanation_darija,
    explanationSpanish: row.explanation_spanish,
    category: row.category,
    difficulty: row.difficulty,
    imagePath: row.image_path,
    imageUrl: questionImageUrl(row.id, row.image_path),
    correctionVideoUrl: row.correction_video_path ?? null,
    isPublished: row.is_published === true,
    options,
    createdAt: toIsoRequired(row.created_at),
    updatedAt: toIsoRequired(row.updated_at),
  };
}

export async function listAdminQuestions(filters?: {
  query?: string;
  category?: string;
  difficulty?: string;
  lessonId?: string;
}): Promise<{ items: AdminQuestion[]; categories: string[] }> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const client = getServiceClient();

  const query = clean(filters?.query, 120).toLowerCase();
  const category = clean(filters?.category, 80);
  const lessonId = clean(filters?.lessonId, 80);

  let rowsQuery = client
    .from("questions")
    .select(QUESTION_SELECT)
    .order("created_at", { ascending: false })
    .limit(500);
  if (category) {
    rowsQuery = rowsQuery.eq("category", category);
  }
  if (filters?.difficulty && DIFFICULTIES.includes(filters.difficulty as QuestionDifficulty)) {
    rowsQuery = rowsQuery.eq("difficulty", filters.difficulty);
  }
  if (lessonId && isUuid(lessonId)) {
    rowsQuery = rowsQuery.eq("lesson_id", lessonId);
  }

  const [{ data: rowData, error: rowError }, { data: categoryData, error: categoryError }] =
    await Promise.all([
      rowsQuery,
      client
        .from("questions")
        .select("category")
        .neq("category", "")
        .order("category", { ascending: true }),
    ]);
  throwIfError(rowError, "Failed to load questions");
  throwIfError(categoryError, "Failed to load question categories");

  let rows = (rowData ?? []) as QuestionRow[];
  if (query) {
    rows = rows.filter((row) =>
      [row.prompt, row.category, row.explanation_darija].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(query),
      ),
    );
  }

  const optionsMap = await readOptions(rows.map((row) => row.id));
  const categories = Array.from(
    new Set(
      ((categoryData ?? []) as Array<{ category: string }>)
        .map((row) => String(row.category ?? "").trim())
        .filter(Boolean),
    ),
  )
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .slice(0, 100);

  return {
    items: rows.map((row) => mapQuestion(row, optionsMap.get(row.id) ?? [])),
    categories,
  };
}

export async function getAdminQuestion(questionId: string): Promise<AdminQuestion | null> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  if (!isSafeRecordId(questionId)) return null;
  const { data, error } = await getServiceClient()
    .from("questions")
    .select(QUESTION_SELECT)
    .eq("id", questionId)
    .maybeSingle();
  throwIfError(error, "Failed to load question");
  if (!data) return null;
  const row = data as QuestionRow;
  const options = await readOptions([questionId]);
  return mapQuestion(row, options.get(questionId) ?? []);
}

async function replaceOptions(
  questionId: string,
  options: Array<{ text: string; isCorrect: boolean }>,
) {
  const client = getServiceClient();
  const { data: existing, error: existingError } = await client
    .from("question_options")
    .select("id")
    .eq("question_id", questionId);
  throwIfError(existingError, "Failed to load current question options");
  const existingIds = ((existing ?? []) as Array<{ id: string }>).map((row) => row.id);

  const { error: insertError } = await client.from("question_options").insert(
    options.map((option, index) => ({
      id: randomUUID(),
      question_id: questionId,
      text: option.text,
      is_correct: option.isCorrect === true,
      sort_order: index,
    })),
  );
  throwIfError(insertError, "Failed to save question options");

  if (existingIds.length > 0) {
    const { error: deleteError } = await client
      .from("question_options")
      .delete()
      .in("id", existingIds);
    throwIfError(deleteError, "Failed to replace question options");
  }
}

export async function createQuestion(
  input: QuestionInput,
): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  const data = validateQuestionInput(input);
  if (!data) return { ok: false, error: "validation" };
  if (!(await lessonExists(data.lessonId))) return { ok: false, error: "notFound" };

  const client = getServiceClient();
  const id = randomUUID();
  const now = new Date().toISOString();
  try {
    const { error } = await client.from("questions").insert({
      id,
      lesson_id: data.lessonId,
      video_id: data.videoId,
      question_type: data.questionType,
      prompt: data.prompt,
      explanation_darija: data.explanationDarija,
      explanation_spanish: data.explanationSpanish,
      category: data.category,
      difficulty: data.difficulty,
      image_path: data.imagePath,
      is_published: data.isPublished,
      created_at: now,
      updated_at: now,
    });
    throwIfError(error, "Failed to create question");

    try {
      await replaceOptions(id, data.options);
    } catch (optionError) {
      await client.from("questions").delete().eq("id", id);
      throw optionError;
    }

    await writeAuditLog(admin.id, AUDIT_ACTIONS.questionCreated, "question", id);
    return { ok: true, id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

/**
 * Loads the published questions of a single video, ordered by position.
 * Used by the admin video-centric question manager and the student quiz.
 */
export async function listQuestionsForVideo(videoId: string): Promise<AdminQuestion[]> {
  if (!isSafeRecordId(videoId)) return [];
  const admin = await getActiveAdmin();
  if (!admin) return [];
  const client = getServiceClient();
  const { data: questionRows, error: questionError } = await client
    .from("questions")
    .select(QUESTION_SELECT)
    .eq("video_id", videoId)
    .eq("is_published", true)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  throwIfError(questionError, "Failed to load questions for video");
  const rows = (questionRows ?? []) as QuestionRow[];
  const optionsMap = await readOptions(rows.map((row) => row.id));
  return rows.map((row) => mapQuestion(row, optionsMap.get(row.id) ?? []));
}

export type ReorderQuestionsResult =
  { ok: true } | { ok: false; error: "unauthorized" | "validation" | "unexpected" };

export async function reorderQuestions(
  videoId: string,
  orderedQuestionIds: string[],
): Promise<ReorderQuestionsResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(videoId)) return { ok: false, error: "validation" };
  if (!Array.isArray(orderedQuestionIds) || orderedQuestionIds.some((id) => !isSafeRecordId(id))) {
    return { ok: false, error: "validation" };
  }
  const client = getServiceClient();
  const now = new Date().toISOString();
  try {
    const updates = orderedQuestionIds.map((questionId, index) =>
      client
        .from("questions")
        .update({ position: index, updated_at: now })
        .eq("id", questionId)
        .eq("video_id", videoId),
    );
    const results = await Promise.all(updates);
    const failed = results.find((result) => result.error);
    if (failed) throw failed.error;
    await writeAuditLog(admin.id, AUDIT_ACTIONS.questionReordered, "question", null, {
      reordered: orderedQuestionIds.length,
      videoId,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateQuestion(
  questionId: string,
  input: QuestionInput,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(questionId)) return { ok: false, error: "notFound" };
  const data = validateQuestionInput(input);
  if (!data) return { ok: false, error: "validation" };
  if (!(await lessonExists(data.lessonId))) return { ok: false, error: "notFound" };

  const client = getServiceClient();
  const { data: existingData, error: existingError } = await client
    .from("questions")
    .select("id, image_path")
    .eq("id", questionId)
    .maybeSingle();
  throwIfError(existingError, "Failed to load question");
  if (!existingData) return { ok: false, error: "notFound" };
  const existing = existingData as {
    id: string;
    image_path: string | null;
    video_id: string | null;
  };

  // Omitting `imagePath` keeps the current stored image (uploaded or URL).
  if (input?.imagePath === undefined) {
    data.imagePath = existing.image_path;
  }
  // Omitting `videoId` keeps the current video association.
  if (input?.videoId === undefined) {
    data.videoId = existing.video_id;
  }

  const previousUploaded =
    existing.image_path && existing.image_path.startsWith("question-images/")
      ? existing.image_path
      : null;

  try {
    const { error } = await client
      .from("questions")
      .update({
        lesson_id: data.lessonId,
        video_id: data.videoId,
        question_type: data.questionType,
        prompt: data.prompt,
        explanation_darija: data.explanationDarija,
        explanation_spanish: data.explanationSpanish,
        category: data.category,
        difficulty: data.difficulty,
        image_path: data.imagePath,
        is_published: data.isPublished,
        updated_at: new Date().toISOString(),
      })
      .eq("id", questionId);
    throwIfError(error, "Failed to update question");
    await replaceOptions(questionId, data.options);
    await writeAuditLog(admin.id, AUDIT_ACTIONS.questionUpdated, "question", questionId);
  } catch {
    return { ok: false, error: "unexpected" };
  }

  if (previousUploaded && previousUploaded !== data.imagePath) {
    // Best-effort cleanup of a replaced uploaded image.
    await deleteStorageObjects([previousUploaded]).catch(() => undefined);
  }
  return { ok: true };
}

export async function deleteQuestion(questionId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(questionId)) return { ok: false, error: "notFound" };
  const client = getServiceClient();
  const { data: existingData, error: existingError } = await client
    .from("questions")
    .select("image_path")
    .eq("id", questionId)
    .maybeSingle();
  throwIfError(existingError, "Failed to load question");
  if (!existingData) return { ok: false, error: "notFound" };
  const existing = existingData as { image_path: string | null };

  try {
    const { error } = await client.from("questions").delete().eq("id", questionId);
    throwIfError(error, "Failed to delete question");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.questionDeleted, "question", questionId);
  } catch {
    return { ok: false, error: "unexpected" };
  }

  if (existing.image_path?.startsWith("question-images/")) {
    await deleteStorageObjects([existing.image_path]).catch(() => undefined);
  }
  return { ok: true };
}

/**
 * Bulk import format (one question per line, `|`, `;` or tab separated):
 * prompt | option1 | option2 | option3 | option4 | correctIndexes | category | difficulty | explanationDarija | explanationSpanish
 */
export async function bulkImportQuestions(text: string): Promise<QuestionBulkResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  const raw = typeof text === "string" ? text.slice(0, 500_000) : "";
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  if (lines.length === 0 || lines.length > 2000) return { ok: false, error: "validation" };

  const client = getServiceClient();
  const now = new Date().toISOString();
  const questionRows: Array<Record<string, unknown>> = [];
  const optionRows: Array<Record<string, unknown>> = [];
  let skipped = 0;

  for (const line of lines) {
    const delimiter = line.includes("|") ? "|" : line.includes("\t") ? "\t" : ";";
    const cells = line.split(delimiter).map((cell) => clean(cell, 1000));
    if (cells.length < 4) {
      skipped += 1;
      continue;
    }
    const prompt = cells[0];
    // Find the correct-indexes cell: the first cell after at least two
    // option cells that matches a list of 1-based numbers.
    let correctIndex = -1;
    for (let index = 2; index < cells.length; index += 1) {
      if (/^\d+(?:\s*,\s*\d+)*$/.test(cells[index])) {
        correctIndex = index;
        break;
      }
    }
    if (correctIndex < 2) {
      skipped += 1;
      continue;
    }
    const optionTexts = cells.slice(1, correctIndex).filter(Boolean);
    if (prompt.length < 2 || optionTexts.length < 2 || optionTexts.length > 8) {
      skipped += 1;
      continue;
    }
    const correctSet = new Set(
      cells[correctIndex]
        .split(",")
        .map((value) => Number(value.trim()))
        .filter((value) => Number.isInteger(value) && value >= 1 && value <= optionTexts.length),
    );
    if (correctSet.size === 0) {
      skipped += 1;
      continue;
    }
    const after = cells.slice(correctIndex + 1);
    const category = clean(after[0], 80);
    const difficultyRaw = clean(after[1], 20).toLowerCase();
    const difficulty: QuestionDifficulty = DIFFICULTIES.includes(
      difficultyRaw as QuestionDifficulty,
    )
      ? (difficultyRaw as QuestionDifficulty)
      : "medium";
    const explanationDarija = clean(after[2], 2000);
    const explanationSpanish = clean(after[3], 2000);
    const questionType: QuestionType = correctSet.size > 1 ? "multiple" : "single";
    const id = randomUUID();
    questionRows.push({
      id,
      lesson_id: null,
      question_type: questionType,
      prompt,
      explanation_darija: explanationDarija,
      explanation_spanish: explanationSpanish,
      category,
      difficulty,
      image_path: null,
      is_published: true,
      created_at: now,
      updated_at: now,
    });
    optionTexts.forEach((optionText, index) => {
      optionRows.push({
        id: randomUUID(),
        question_id: id,
        text: optionText,
        is_correct: correctSet.has(index + 1),
        sort_order: index,
      });
    });
  }

  const imported = questionRows.length;
  if (imported === 0) return { ok: false, error: "validation" };

  const insertedQuestionIds: string[] = [];
  try {
    for (let index = 0; index < questionRows.length; index += 200) {
      const chunk = questionRows.slice(index, index + 200);
      const { error } = await client.from("questions").insert(chunk);
      throwIfError(error, "Failed to import questions");
      insertedQuestionIds.push(...chunk.map((row) => String(row.id)));
    }
    for (let index = 0; index < optionRows.length; index += 500) {
      const chunk = optionRows.slice(index, index + 500);
      const { error } = await client.from("question_options").insert(chunk);
      throwIfError(error, "Failed to import question options");
    }
  } catch {
    if (insertedQuestionIds.length > 0) {
      await client
        .from("questions")
        .delete()
        .in("id", insertedQuestionIds)
        .then(
          () => undefined,
          () => undefined,
        );
    }
    return { ok: false, error: "unexpected" };
  }

  await writeAuditLog(admin.id, AUDIT_ACTIONS.questionImported, "question", null, {
    imported,
    skipped,
  });
  return { ok: true, imported, skipped };
}

export async function commitQuestionCorrectionVideo(
  questionId: string,
  input: { storagePath: string },
): Promise<MutationResult<{ previousPath: string | null }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (
    !isSafeRecordId(questionId) ||
    !input ||
    typeof input.storagePath !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9/_.-]{0,300}$/.test(input.storagePath) ||
    input.storagePath.includes("..") ||
    input.storagePath.startsWith("/") ||
    input.storagePath.endsWith("/")
  ) {
    return { ok: false, error: "validation" };
  }
  const client = getServiceClient();
  const { data: rowData, error: rowError } = await client
    .from("questions")
    .select("correction_video_path")
    .eq("id", questionId)
    .maybeSingle();
  throwIfError(rowError, "Failed to load question");
  if (!rowData) return { ok: false, error: "notFound" };
  const row = rowData as { correction_video_path: string | null };

  try {
    const { error } = await client
      .from("questions")
      .update({
        correction_video_path: input.storagePath,
        updated_at: new Date().toISOString(),
      })
      .eq("id", questionId);
    throwIfError(error, "Failed to store correction video");
    await writeAuditLog(
      admin.id,
      AUDIT_ACTIONS.questionCorrectionVideoUpdated,
      "question",
      questionId,
    );
  } catch {
    return { ok: false, error: "unexpected" };
  }

  const previousPath = row.correction_video_path ?? null;
  return { ok: true, previousPath };
}

export async function commitQuestionCorrectionVideoGdrive(
  questionId: string,
  input: { gdriveUrl: string | null },
): Promise<MutationResult<{ previousPath: string | null }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(questionId)) return { ok: false, error: "notFound" };

  const gdriveUrl = input?.gdriveUrl ?? null;
  if (gdriveUrl !== null) {
    const trimmed = gdriveUrl.trim();
    if (trimmed.length === 0) {
      return { ok: false, error: "validation" };
    }
    if (
      !/^https:\/\/drive\.google\.com\/(file\/d\/[A-Za-z0-9_-]+|open\?id=[A-Za-z0-9_-]+)/.test(
        trimmed,
      )
    ) {
      return { ok: false, error: "validation" };
    }
  }

  const client = getServiceClient();
  const { data: rowData, error: rowError } = await client
    .from("questions")
    .select("correction_video_path")
    .eq("id", questionId)
    .maybeSingle();
  throwIfError(rowError, "Failed to load question");
  if (!rowData) return { ok: false, error: "notFound" };
  const row = rowData as { correction_video_path: string | null };

  try {
    const { error } = await client
      .from("questions")
      .update({
        correction_video_path: gdriveUrl,
        updated_at: new Date().toISOString(),
      })
      .eq("id", questionId);
    throwIfError(error, "Failed to store correction video URL");
  } catch (err) {
    console.error("[commitQuestionCorrectionVideoGdrive] update failed:", err);
    return { ok: false, error: "unexpected" };
  }

  try {
    await writeAuditLog(
      admin.id,
      AUDIT_ACTIONS.questionCorrectionVideoUpdated,
      "question",
      questionId,
    );
  } catch (err) {
    console.error("[commitQuestionCorrectionVideoGdrive] audit log failed:", err);
  }

  const previousPath = row.correction_video_path ?? null;
  return { ok: true, previousPath };
}

export async function commitQuestionImage(
  questionId: string,
  input: { storagePath: string },
): Promise<MutationResult<{ previousPath: string | null }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (
    !isSafeRecordId(questionId) ||
    !input ||
    typeof input.storagePath !== "string" ||
    !/^question-images\/[A-Za-z0-9._-]+$/.test(input.storagePath) ||
    input.storagePath.includes("..")
  ) {
    return { ok: false, error: "validation" };
  }
  const client = getServiceClient();
  const { data: rowData, error: rowError } = await client
    .from("questions")
    .select("image_path")
    .eq("id", questionId)
    .maybeSingle();
  throwIfError(rowError, "Failed to load question");
  if (!rowData) return { ok: false, error: "notFound" };
  const row = rowData as { image_path: string | null };

  try {
    const { error } = await client
      .from("questions")
      .update({
        image_path: input.storagePath,
        updated_at: new Date().toISOString(),
      })
      .eq("id", questionId);
    throwIfError(error, "Failed to store question image");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.questionImageUpdated, "question", questionId);
  } catch {
    return { ok: false, error: "unexpected" };
  }

  const previousPath = row.image_path?.startsWith("question-images/") ? row.image_path : null;
  return { ok: true, previousPath };
}

export async function removeQuestionImage(questionId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(questionId)) return { ok: false, error: "notFound" };
  const client = getServiceClient();
  const { data: rowData, error: rowError } = await client
    .from("questions")
    .select("image_path")
    .eq("id", questionId)
    .maybeSingle();
  throwIfError(rowError, "Failed to load question");
  if (!rowData) return { ok: false, error: "notFound" };
  const row = rowData as { image_path: string | null };
  if (!row.image_path) return { ok: true };
  try {
    const { error } = await client
      .from("questions")
      .update({ image_path: null, updated_at: new Date().toISOString() })
      .eq("id", questionId);
    throwIfError(error, "Failed to remove question image");
  } catch {
    return { ok: false, error: "unexpected" };
  }
  if (row.image_path.startsWith("question-images/")) {
    if (!isSupabaseAdminConfigured()) return { ok: false, error: "storageError" };
    const removed = await deleteStorageObjects([row.image_path]);
    if (!removed.ok) return { ok: false, error: "storageError" };
  }
  return { ok: true };
}

export async function getQuestionImageAuthorization(
  questionId: string,
): Promise<{ allowed: true; storagePath: string } | { allowed: false }> {
  if (!isSafeRecordId(questionId)) return { allowed: false };
  const { data, error } = await getServiceClient()
    .from("questions")
    .select("image_path, is_published")
    .eq("id", questionId)
    .maybeSingle();
  if (error || !data) return { allowed: false };
  const row = data as { image_path: string | null; is_published: boolean };
  if (!row.image_path || !row.image_path.startsWith("question-images/")) {
    return { allowed: false };
  }
  if (row.is_published !== true) {
    // Draft question images are visible only to a verified admin context.
    const admin = await getActiveAdmin().catch(() => null);
    if (!admin) return { allowed: false };
  }
  return { allowed: true, storagePath: row.image_path };
}

export async function toggleQuestionPublished(
  questionId: string,
  isPublished: boolean,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(questionId)) return { ok: false, error: "notFound" };

  const client = getServiceClient();
  const { error } = await client
    .from("questions")
    .update({
      is_published: isPublished,
      updated_at: new Date().toISOString(),
    })
    .eq("id", questionId);
  throwIfError(error, "Failed to toggle question publication");
  await writeAuditLog(admin.id, AUDIT_ACTIONS.questionUpdated, "question", questionId, {
    published: isPublished,
  });
  return { ok: true };
}
