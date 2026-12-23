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

export type AdminVocabulary = {
  id: string;
  spanish: string;
  darija: string;
  french: string;
  category: string;
  notes: string;
  lessonIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type VocabularyInput = {
  spanish: string;
  darija: string;
  french?: string;
  category?: string;
  notes?: string;
  lessonIds?: string[];
};

export type VocabularyBulkResult =
  | { ok: true; imported: number; skipped: number }
  | { ok: false, error: "unauthorized" | "validation" | "unexpected" };

function clean(value: unknown, max: number) {
  return typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, max)
    : "";
}

function validateVocabulary(input: VocabularyInput) {
  const spanish = clean(input?.spanish, 200);
  const darija = clean(input?.darija, 300);
  const french = clean(input?.french, 300);
  const category = clean(input?.category, 80);
  const notes = clean(input?.notes, 600);
  const lessonIds = Array.isArray(input?.lessonIds)
    ? Array.from(new Set(input.lessonIds.map(String).filter(isSafeRecordId))).slice(0, 500)
    : [];
  if (!spanish || !darija) return null;
  return { spanish, darija, french, category, notes, lessonIds };
}

async function existingLessonIds(lessonIds: string[]): Promise<string[]> {
  if (lessonIds.length === 0) return [];
  const ids = uniqueValidUuids(lessonIds);
  if (ids.length === 0) return [];
  const { data, error } = await getServiceClient().from("lessons").select("id").in("id", ids);
  throwIfError(error, "Failed to verify lessons");
  const found = new Set(((data ?? []) as Array<{ id: string }>).map((row) => row.id));
  return ids.filter((id) => found.has(id));
}

async function readLessonLinks(vocabularyIds: string[]) {
  const map = new Map<string, string[]>();
  if (vocabularyIds.length === 0) return map;
  const { data, error } = await getServiceClient()
    .from("lesson_vocabulary")
    .select("vocabulary_id, lesson_id")
    .in("vocabulary_id", vocabularyIds)
    .order("lesson_id", { ascending: true });
  throwIfError(error, "Failed to load lesson vocabulary links");
  for (const row of (data ?? []) as Array<{ vocabulary_id: string; lesson_id: string }>) {
    const list = map.get(row.vocabulary_id) ?? [];
    list.push(row.lesson_id);
    map.set(row.vocabulary_id, list);
  }
  return map;
}

type VocabularyRow = {
  id: string;
  spanish: string;
  darija: string;
  french: string;
  category: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

function mapVocabulary(row: VocabularyRow, lessonIds: string[]): AdminVocabulary {
  return {
    id: row.id,
    spanish: row.spanish,
    darija: row.darija,
    french: row.french,
    category: row.category,
    notes: row.notes,
    lessonIds,
    createdAt: toIsoRequired(row.created_at),
    updatedAt: toIsoRequired(row.updated_at),
  };
}

export async function listAdminVocabulary(filters: {
  query?: string;
  category?: string;
  lessonId?: string;
}): Promise<{ items: AdminVocabulary[]; categories: string[] }> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const client = getServiceClient();

  const query = clean(filters.query, 120).toLowerCase();
  const category = clean(filters.category, 80);
  let lessonId: string | null = null;
  if (clean(filters.lessonId, 80) && isUuid(clean(filters.lessonId, 80))) {
    lessonId = clean(filters.lessonId, 80);
  }

  const linkedVocabIds = new Set<string>();
  if (lessonId) {
    const { data: links, error: linkError } = await client
      .from("lesson_vocabulary")
      .select("vocabulary_id")
      .eq("lesson_id", lessonId);
    throwIfError(linkError, "Failed to filter vocabulary by lesson");
    for (const row of (links ?? []) as Array<{ vocabulary_id: string }>) {
      linkedVocabIds.add(row.vocabulary_id);
    }
  }

  let rowsQuery = client
    .from("vocabulary")
    .select("id, spanish, darija, french, category, notes, created_at, updated_at")
    .order("created_at", { ascending: false })
    .limit(500);
  if (category) {
    rowsQuery = rowsQuery.eq("category", category);
  }

  const [{ data: rowData, error: rowError }, { data: categoryData, error: categoryError }] =
    await Promise.all([
      rowsQuery,
      client
        .from("vocabulary")
        .select("category")
        .neq("category", "")
        .order("category", { ascending: true }),
    ]);
  throwIfError(rowError, "Failed to load vocabulary");
  throwIfError(categoryError, "Failed to load vocabulary categories");

  let rows = (rowData ?? []) as VocabularyRow[];
  if (lessonId) {
    rows = rows.filter((row) => linkedVocabIds.has(row.id));
  }
  if (query) {
    rows = rows.filter((row) =>
      [row.spanish, row.darija, row.french, row.category].some((value) =>
        String(value ?? "").toLowerCase().includes(query),
      ),
    );
  }

  const links = await readLessonLinks(rows.map((row) => row.id));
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
    items: rows.map((row) => mapVocabulary(row, links.get(row.id) ?? [])),
    categories,
  };
}

export async function listVocabularyLessonOptions(): Promise<
  Array<{ id: string; title: string; courseTitle: string }>
> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const client = getServiceClient();
  const [{ data: lessonData, error: lessonError }, { data: courseData, error: courseError }] =
    await Promise.all([
      client
        .from("lessons")
        .select("id, title, course_id, lesson_order, created_at")
        .order("lesson_order", { ascending: true })
        .order("created_at", { ascending: true })
        .limit(1000),
      client.from("courses").select("id, title, sort_order, created_at"),
    ]);
  throwIfError(lessonError, "Failed to load lessons");
  throwIfError(courseError, "Failed to load courses");

  const courseById = new Map(
    (
      (courseData ?? []) as Array<{
        id: string;
        title: string;
        sort_order: number;
        created_at: string;
      }>
    ).map((row) => [row.id, row]),
  );

  const lessonRows = (
    (lessonData ?? []) as Array<{
      id: string;
      title: string;
      course_id: string;
      lesson_order: number;
      created_at: string;
    }>
  ).filter((row) => courseById.has(row.course_id));

  lessonRows.sort((a, b) => {
    const courseA = courseById.get(a.course_id)!;
    const courseB = courseById.get(b.course_id)!;
    return (
      Number(courseA.sort_order) - Number(courseB.sort_order) ||
      String(courseA.created_at).localeCompare(String(courseB.created_at)) ||
      Number(a.lesson_order) - Number(b.lesson_order) ||
      String(a.created_at).localeCompare(String(b.created_at))
    );
  });

  return lessonRows
    .slice(0, 1000)
    .map((row) => ({
      id: row.id,
      title: row.title,
      courseTitle: courseById.get(row.course_id)!.title,
    }));
}

async function replaceLessonLinks(vocabularyId: string, lessonIds: string[]) {
  const client = getServiceClient();
  const { error: deleteError } = await client
    .from("lesson_vocabulary")
    .delete()
    .eq("vocabulary_id", vocabularyId);
  throwIfError(deleteError, "Failed to update vocabulary lesson links");

  if (lessonIds.length === 0) return;
  const { error: insertError } = await client.from("lesson_vocabulary").insert(
    lessonIds.map((lessonId) => ({
      lesson_id: lessonId,
      vocabulary_id: vocabularyId,
    })),
  );
  throwIfError(insertError, "Failed to save vocabulary lesson links");
}

export async function createVocabulary(
  input: VocabularyInput,
): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  const data = validateVocabulary(input);
  if (!data) return { ok: false, error: "validation" };
  const id = randomUUID();
  const now = new Date().toISOString();
  const client = getServiceClient();
  try {
    const lessonIds = await existingLessonIds(data.lessonIds);
    const { error } = await client.from("vocabulary").insert({
      id,
      spanish: data.spanish,
      darija: data.darija,
      french: data.french,
      category: data.category,
      notes: data.notes,
      created_at: now,
      updated_at: now,
    });
    throwIfError(error, "Failed to create vocabulary");

    try {
      await replaceLessonLinks(id, lessonIds);
    } catch (linkError) {
      await client.from("vocabulary").delete().eq("id", id);
      throw linkError;
    }

    await writeAuditLog(admin.id, AUDIT_ACTIONS.vocabularyCreated, "vocabulary", id);
    return { ok: true, id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateVocabulary(
  vocabularyId: string,
  input: VocabularyInput,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(vocabularyId)) return { ok: false, error: "notFound" };
  const data = validateVocabulary(input);
  if (!data) return { ok: false, error: "validation" };
  const client = getServiceClient();

  try {
    const { data: existing, error: existingError } = await client
      .from("vocabulary")
      .select("id")
      .eq("id", vocabularyId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load vocabulary");
    if (!existing) return { ok: false, error: "notFound" };

    const lessonIds = await existingLessonIds(data.lessonIds);
    const { error } = await client
      .from("vocabulary")
      .update({
        spanish: data.spanish,
        darija: data.darija,
        french: data.french,
        category: data.category,
        notes: data.notes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", vocabularyId);
    throwIfError(error, "Failed to update vocabulary");
    await replaceLessonLinks(vocabularyId, lessonIds);
    await writeAuditLog(admin.id, AUDIT_ACTIONS.vocabularyUpdated, "vocabulary", vocabularyId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function deleteVocabulary(vocabularyId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(vocabularyId)) return { ok: false, error: "notFound" };
  try {
    const { data, error } = await getServiceClient()
      .from("vocabulary")
      .delete()
      .eq("id", vocabularyId)
      .select("id");
    throwIfError(error, "Failed to delete vocabulary");
    if (!data || data.length === 0) return { ok: false, error: "notFound" };
    await writeAuditLog(admin.id, AUDIT_ACTIONS.vocabularyDeleted, "vocabulary", vocabularyId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function setVocabularyLessons(
  vocabularyId: string,
  lessonIds: string[],
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(vocabularyId)) return { ok: false, error: "notFound" };
  const client = getServiceClient();

  try {
    const { data: existing, error: existingError } = await client
      .from("vocabulary")
      .select("id")
      .eq("id", vocabularyId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load vocabulary");
    if (!existing) return { ok: false, error: "notFound" };

    const safeIds = await existingLessonIds(
      Array.isArray(lessonIds)
        ? Array.from(new Set(lessonIds.map(String).filter(isSafeRecordId)))
        : [],
    );
    await replaceLessonLinks(vocabularyId, safeIds);
    await writeAuditLog(admin.id, AUDIT_ACTIONS.vocabularyAssigned, "vocabulary", vocabularyId, {
      lessons: safeIds.length,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

/**
 * Bulk import lines in the format:
 * `spanish | darija | french (optional) | category (optional) | notes (optional)`
 * Pipe, semicolon or tab delimiters are accepted.
 */
export async function bulkImportVocabulary(text: string): Promise<VocabularyBulkResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  const raw = typeof text === "string" ? text.slice(0, 500_000) : "";
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  if (lines.length === 0) return { ok: false, error: "validation" };
  if (lines.length > 5000) return { ok: false, error: "validation" };

  const parsed: Array<{
    spanish: string;
    darija: string;
    french: string;
    category: string;
    notes: string;
  }> = [];
  let skipped = 0;
  for (const line of lines) {
    const delimiter = line.includes("|") ? "|" : line.includes("\t") ? "\t" : ";";
    const cells = line.split(delimiter).map((cell) => clean(cell, 600));
    const spanish = clean(cells[0], 200);
    const darija = clean(cells[1], 300);
    if (!spanish || !darija) {
      skipped += 1;
      continue;
    }
    parsed.push({
      spanish,
      darija,
      french: clean(cells[2], 300),
      category: clean(cells[3], 80),
      notes: clean(cells[4], 600),
    });
  }
  if (parsed.length === 0) return { ok: false, error: "validation" };

  const client = getServiceClient();
  const now = new Date().toISOString();
  try {
    const rows = parsed.map((item) => ({
      id: randomUUID(),
      spanish: item.spanish,
      darija: item.darija,
      french: item.french,
      category: item.category,
      notes: item.notes,
      created_at: now,
      updated_at: now,
    }));

    for (let index = 0; index < rows.length; index += 500) {
      const chunk = rows.slice(index, index + 500);
      const { error } = await client.from("vocabulary").insert(chunk);
      throwIfError(error, "Failed to import vocabulary");
    }

    await writeAuditLog(admin.id, AUDIT_ACTIONS.vocabularyImported, "vocabulary", null, {
      imported: parsed.length,
      skipped,
    });
    return { ok: true, imported: parsed.length, skipped };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}
