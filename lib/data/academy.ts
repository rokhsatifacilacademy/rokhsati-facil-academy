import "server-only";

import { randomUUID } from "node:crypto";

import { getActiveAdmin, getActiveStudent, requireStudentAccess } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { AUDIT_ACTIONS, writeAuditLog, type AuditAction } from "@/lib/data/audit";
import { isGoogleDriveStoragePath } from "@/lib/gdrive";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import {
  getServiceClient,
  isSafeRecordId,
  isUuid,
  throwIfError,
  toIso,
  toIsoRequired,
} from "@/lib/supabase/data";
import { copyStorageObject, deleteStorageObjects } from "@/lib/supabase/storage";

export { isSafeRecordId };

export type CourseLanguage = "ar" | "es" | "fr" | "mixed";
export type LessonAccess = "FREE" | "LOCKED";
export type LessonPublication = "PUBLISHED" | "DRAFT";
export type VideoUploadStatus = "missing" | "ready";

export type AdminCourse = {
  id: string;
  title: string;
  description: string;
  language: CourseLanguage;
  isPublished: boolean;
  publication: LessonPublication;
  sortOrder: number;
  lessonCount: number;
  publishedLessonCount: number;
  hasThumbnail: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AdminLesson = {
  id: string;
  courseId: string;
  courseTitle: string;
  unitId: string | null;
  sections: {
    vocabulary: boolean;
    vocabTest: boolean;
    video: boolean;
    quiz: boolean;
    exam: boolean;
  };
  title: string;
  description: string;
  lessonOrder: number;
  durationSeconds: number | null;
  isFree: boolean;
  access: LessonAccess;
  isPublished: boolean;
  publication: LessonPublication;
  videoStatus: VideoUploadStatus;
  hasVideo: boolean;
  videoOriginalName: string | null;
  videoSizeBytes: number | null;
  videoMimeType: string | null;
  hasThumbnail: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CatalogLesson = {
  id: string;
  courseId: string;
  courseTitle: string;
  courseDescription: string;
  unitId: string | null;
  unitCode: string | null;
  unitTitle: string | null;
  unitThumbnailUrl: string | null;
  title: string;
  description: string;
  lessonOrder: number;
  durationSeconds: number | null;
  isFree: boolean;
  access: LessonAccess;
  hasThumbnail: boolean;
  thumbnailUrl: string | null;
  createdAt: string;
};

export type CatalogCourse = {
  id: string;
  title: string;
  description: string;
  language: CourseLanguage;
  totalLessons: number;
  availableLessons: number;
  lockedLessons: number;
  lessons: CatalogLesson[];
};

export type PublicCatalog = {
  courses: CatalogCourse[];
  totalPublishedLessons: number;
  totalFreeLessons: number;
  freeLesson: CatalogLesson | null;
};

export type StudentLessonProgressStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";

export type StudentCourseLesson = CatalogLesson & {
  status: StudentLessonProgressStatus;
  watchedSeconds: number;
  completed: boolean;
  progressPercent: number;
  lastWatchedAt: string | null;
};

export type StudentCourseOverview = {
  id: string;
  title: string;
  description: string;
  language: CourseLanguage;
  totalLessons: number;
  availableLessons: number;
  lockedLessons: number;
  completedLessons: number;
  inProgressLessons: number;
  progressPercent: number;
  lessons: StudentCourseLesson[];
};

export type StudentLearningDashboard = {
  courses: StudentCourseOverview[];
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
  availableLessons: number;
  lockedLessons: number;
  overallPercent: number;
  continueLesson: StudentCourseLesson | null;
};

export type LessonAuthorizationRecord = {
  id: string;
  courseId: string;
  title: string;
  description: string;
  courseTitle: string;
  courseDescription: string;
  lessonOrder: number;
  isPublished: boolean;
  courseIsPublished: boolean;
  isFree: boolean;
  videoStatus: VideoUploadStatus;
  videoStoragePath: string | null;
  videoMimeType: string | null;
  videoOriginalName: string | null;
  videoSizeBytes: number | null;
  durationSeconds: number | null;
  thumbnailPath: string | null;
};

export type LessonViewMetadata = {
  id: string;
  courseId: string;
  courseTitle: string;
  courseDescription: string;
  title: string;
  description: string;
  lessonOrder: number;
  durationSeconds: number | null;
  isFree: boolean;
  access: LessonAccess;
  hasThumbnail: boolean;
  thumbnailUrl: string | null;
  isPublished: boolean;
  isAdminPreview: boolean;
};

export type StudentLessonProgressSnapshot = {
  watchedSeconds: number;
  completed: boolean;
  progressPercent: number;
};

export type StudentAcademyActivity = {
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
  progressPercent: number;
  lessons: Array<{
    id: string;
    title: string;
    courseTitle: string;
    durationSeconds: number | null;
    watchedSeconds: number;
    completed: boolean;
    lastWatchedAt: string | null;
  }>;
};

export type MutationError =
  | "unauthorized"
  | "validation"
  | "notFound"
  | "courseNotFound"
  | "videoRequired"
  | "hasLessons"
  | "invalidState"
  | "storageError"
  | "unexpected";

export type MutationResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? Record<never, never> : T))
  | { ok: false, error: MutationError };

export type CourseInput = {
  title: string;
  description: string;
  language: CourseLanguage;
  sortOrder: number;
  isPublished: boolean;
};

export type LessonInput = {
  title: string;
  description: string;
  courseId: string;
  unitId?: string | null;
  lessonOrder: number;
  durationSeconds: number | null;
  isFree: boolean;
  isPublished: boolean;
  sections?: Partial<LessonSections>;
};

export type LessonSections = {
  vocabulary: boolean;
  vocabTest: boolean;
  video: boolean;
  quiz: boolean;
  exam: boolean;
};

type CourseRow = {
  id: string;
  title: string;
  description: string;
  thumbnail_path: string | null;
  language: CourseLanguage;
  is_published: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type AdminLessonRow = {
  id: string;
  course_id: string;
  unit_id: string | null;
  section_vocabulary: boolean;
  section_vocab_test: boolean;
  section_video: boolean;
  section_quiz: boolean;
  section_exam: boolean;
  title: string;
  description: string;
  lesson_order: number;
  duration_seconds: number | null;
  is_free: boolean;
  is_published: boolean;
  video_storage_path: string | null;
  video_mime_type: string | null;
  video_size_bytes: number | null;
  video_original_name: string | null;
  video_upload_status: VideoUploadStatus;
  thumbnail_path: string | null;
  created_at: string;
  updated_at: string;
};

const COURSE_LANGUAGES: CourseLanguage[] = ["ar", "es", "fr", "mixed"];
const MAX_TITLE = 160;
const MAX_DESCRIPTION = 5000;
const MAX_ORDER = 100000;
const MAX_DURATION_SECONDS = 24 * 60 * 60;

function textValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function integerValue(value: unknown, min: number, max: number) {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value >= min && value <= max ? value : null;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed >= min && parsed <= max) {
      return parsed;
    }
  }

  return null;
}

function optionalDurationSeconds(value: unknown): number | null | "invalid" {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = integerValue(value, 1, MAX_DURATION_SECONDS);
  return parsed === null ? "invalid" : parsed;
}

function thumbnailUrlFor(lessonId: string, thumbnailPath: string | null) {
  return thumbnailPath ? `/api/lessons/${encodeURIComponent(lessonId)}/thumbnail` : null;
}

function unitThumbnailUrlFor(unitId: string, thumbnailPath: string | null) {
  return thumbnailPath ? `/api/units/${encodeURIComponent(unitId)}/thumbnail` : null;
}

function accessOf(isFree: number | boolean) {
  return isFree === true || Number(isFree) === 1 ? ("FREE" as const) : ("LOCKED" as const);
}

async function writeLessonAudit(
  actorId: string,
  action: AuditAction,
  entityId: string,
  metadata?: Record<string, string | number | boolean | null>,
) {
  try {
    await writeAuditLog(actorId, action, "lesson", entityId, metadata);
  } catch {
    // Audit logging must never break the committed admin mutation.
  }
}

async function writeCourseAudit(
  actorId: string,
  action: AuditAction,
  entityId: string,
  metadata?: Record<string, string | number | boolean | null>,
) {
  try {
    await writeAuditLog(actorId, action, "course", entityId, metadata);
  } catch {
    // Audit logging must never break the committed admin mutation.
  }
}

async function requireAdminRead() {
  const admin = await getActiveAdmin();
  if (!admin) {
    throw new Error("Unauthorized");
  }
  return admin;
}

function validateCourseInput(raw: CourseInput) {
  const title = textValue(raw?.title);
  const description = textValue(raw?.description);
  const language = COURSE_LANGUAGES.includes(raw?.language) ? raw.language : null;
  const rawSortOrder = (raw as { sortOrder?: unknown })?.sortOrder;
  const sortOrder =
    rawSortOrder === undefined || rawSortOrder === null || rawSortOrder === ""
      ? 0
      : integerValue(rawSortOrder, 0, MAX_ORDER);

  if (
    title.length < 2 ||
    title.length > MAX_TITLE ||
    description.length > MAX_DESCRIPTION ||
    !language ||
    sortOrder === null
  ) {
    return null;
  }

  return {
    title,
    description,
    language,
    sortOrder,
    isPublished: raw.isPublished === true,
  };
}

function validateLessonInput(raw: LessonInput) {
  const title = textValue(raw?.title);
  const description = textValue(raw?.description);
  const courseId = textValue(raw?.courseId);
  const rawLessonOrder = (raw as { lessonOrder?: unknown })?.lessonOrder;
  const lessonOrder =
    rawLessonOrder === undefined || rawLessonOrder === null || rawLessonOrder === ""
      ? 0
      : integerValue(rawLessonOrder, 0, MAX_ORDER);
  const durationSeconds = optionalDurationSeconds(raw?.durationSeconds);
  const rawUnitId = (raw as { unitId?: unknown })?.unitId;
  const unitId =
    rawUnitId === undefined || rawUnitId === null || rawUnitId === ""
      ? null
      : isUuid(rawUnitId)
        ? rawUnitId
        : "invalid";
  const rawSections = (raw as { sections?: Partial<Record<keyof LessonSections, unknown>> })?.sections;
  const sections: Partial<LessonSections> | undefined = rawSections
    ? {
        ...(rawSections.vocabulary !== undefined ? { vocabulary: rawSections.vocabulary === true } : {}),
        ...(rawSections.vocabTest !== undefined ? { vocabTest: rawSections.vocabTest === true } : {}),
        ...(rawSections.video !== undefined ? { video: rawSections.video === true } : {}),
        ...(rawSections.quiz !== undefined ? { quiz: rawSections.quiz === true } : {}),
        ...(rawSections.exam !== undefined ? { exam: rawSections.exam === true } : {}),
      }
    : undefined;

  if (
    title.length < 2 ||
    title.length > MAX_TITLE ||
    description.length > MAX_DESCRIPTION ||
    !isUuid(courseId) ||
    lessonOrder === null ||
    durationSeconds === "invalid" ||
    unitId === "invalid"
  ) {
    return null;
  }

  return {
    title,
    description,
    courseId,
    unitId,
    lessonOrder,
    durationSeconds,
    isFree: raw.isFree === true,
    isPublished: raw.isPublished === true,
    sections,
  };
}

async function unitBelongsToCourse(unitId: string | null | undefined, courseId: string) {
  if (unitId === undefined || unitId === null || unitId === "") return true;
  if (!isUuid(unitId) || !isUuid(courseId)) return false;
  const { data, error } = await getServiceClient()
    .from("units")
    .select("id")
    .eq("id", unitId)
    .eq("course_id", courseId)
    .maybeSingle();
  throwIfError(error, "Failed to check unit");
  return Boolean(data);
}

async function courseExists(courseId: string) {
  if (!isUuid(courseId)) return false;
  const { data, error } = await getServiceClient()
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .maybeSingle();
  throwIfError(error, "Failed to check course");
  return Boolean(data);
}

/* -------------------------------------------------------------------------- */
/* Admin reads                                                                */
/* -------------------------------------------------------------------------- */

function mapAdminLesson(row: AdminLessonRow, courseTitle: string): AdminLesson {
  const hasVideo =
    row.video_upload_status === "ready" &&
    row.video_storage_path !== null &&
    row.video_storage_path.length > 0;
  const isFree = row.is_free === true;

  return {
    id: row.id,
    courseId: row.course_id,
    courseTitle,
    unitId: row.unit_id ?? null,
    sections: {
      vocabulary: row.section_vocabulary !== false,
      vocabTest: row.section_vocab_test !== false,
      video: row.section_video !== false,
      quiz: row.section_quiz !== false,
      exam: row.section_exam !== false,
    },
    title: row.title,
    description: row.description,
    lessonOrder: Number(row.lesson_order),
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    isFree,
    access: accessOf(isFree),
    isPublished: row.is_published === true,
    publication: row.is_published === true ? "PUBLISHED" : "DRAFT",
    videoStatus: hasVideo ? "ready" : "missing",
    hasVideo,
    videoOriginalName: row.video_original_name,
    videoSizeBytes: row.video_size_bytes === null ? null : Number(row.video_size_bytes),
    videoMimeType: row.video_mime_type,
    hasThumbnail: Boolean(row.thumbnail_path),
    createdAt: toIsoRequired(row.created_at),
    updatedAt: toIsoRequired(row.updated_at),
  };
}

export async function listAdminCourses(): Promise<AdminCourse[]> {
  await requireAdminRead();
  const client = getServiceClient();
  const [{ data: courses, error: coursesError }, { data: lessons, error: lessonsError }] =
    await Promise.all([
      client
        .from("courses")
        .select(
          "id, title, description, thumbnail_path, language, is_published, sort_order, created_at, updated_at",
        )
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      client.from("lessons").select("course_id, is_published"),
    ]);
  throwIfError(coursesError, "Failed to load courses");
  throwIfError(lessonsError, "Failed to load lessons");

  const lessonCounts = new Map<string, { total: number; published: number }>();
  for (const row of (lessons ?? []) as Array<{ course_id: string; is_published: boolean }>) {
    const entry = lessonCounts.get(row.course_id) ?? { total: 0, published: 0 };
    entry.total += 1;
    if (row.is_published === true) entry.published += 1;
    lessonCounts.set(row.course_id, entry);
  }

  return ((courses ?? []) as CourseRow[]).map((row) => {
    const counts = lessonCounts.get(row.id) ?? { total: 0, published: 0 };
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      language: row.language,
      isPublished: row.is_published === true,
      publication: row.is_published === true ? "PUBLISHED" : "DRAFT",
      sortOrder: Number(row.sort_order),
      lessonCount: counts.total,
      publishedLessonCount: counts.published,
      hasThumbnail: Boolean(row.thumbnail_path),
      createdAt: toIsoRequired(row.created_at),
      updatedAt: toIsoRequired(row.updated_at),
    };
  });
}

export async function listAdminLessons(filters?: {
  query?: string;
  courseId?: string;
  access?: "FREE" | "LOCKED";
  status?: "PUBLISHED" | "DRAFT";
}): Promise<AdminLesson[]> {
  await requireAdminRead();
  const client = getServiceClient();
  const [{ data: courses, error: coursesError }, { data: lessons, error: lessonsError }] =
    await Promise.all([
      client
        .from("courses")
        .select("id, title, sort_order, created_at")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      client
        .from("lessons")
        .select(
          `id, course_id, unit_id, section_vocabulary, section_vocab_test, section_video,
           section_quiz, section_exam, title, description, lesson_order, duration_seconds,
           is_free, is_published, video_storage_path, video_mime_type, video_size_bytes,
           video_original_name, video_upload_status, thumbnail_path, created_at, updated_at`,
        ),
    ]);
  throwIfError(coursesError, "Failed to load courses");
  throwIfError(lessonsError, "Failed to load lessons");

  const courseOrders = new Map(
    ((courses ?? []) as Array<{
      id: string;
      title: string;
      sort_order: number;
      created_at: string;
    }>).map((row) => [row.id, row]),
  );

  const query = textValue(filters?.query).slice(0, 120).toLowerCase();
  const courseFilter =
    filters?.courseId && isUuid(filters.courseId) ? filters.courseId : null;

  const rows = ((lessons ?? []) as AdminLessonRow[])
    .filter((row) => {
      const course = courseOrders.get(row.course_id);
      if (!course) return false;
      if (courseFilter && row.course_id !== courseFilter) return false;
      if (filters?.access === "FREE" && row.is_free !== true) return false;
      if (filters?.access === "LOCKED" && row.is_free === true) return false;
      if (filters?.status === "PUBLISHED" && row.is_published !== true) return false;
      if (filters?.status === "DRAFT" && row.is_published === true) return false;
      if (query) {
        return [row.title, row.description, course.title].some((value) =>
          value.toLowerCase().includes(query),
        );
      }
      return true;
    })
    .sort((a, b) => {
      const courseA = courseOrders.get(a.course_id)!;
      const courseB = courseOrders.get(b.course_id)!;
      return (
        Number(courseA.sort_order) - Number(courseB.sort_order) ||
        String(courseA.created_at).localeCompare(String(courseB.created_at)) ||
        Number(a.lesson_order) - Number(b.lesson_order) ||
        String(a.created_at).localeCompare(String(b.created_at))
      );
    })
    .slice(0, 500);

  return rows.map((row) => mapAdminLesson(row, courseOrders.get(row.course_id)!.title));
}

/* -------------------------------------------------------------------------- */
/* Public catalog & student dashboard reads                                   */
/* -------------------------------------------------------------------------- */

type CatalogQueryRow = {
  course_id: string;
  course_title: string;
  course_description: string;
  course_language: CourseLanguage;
  lesson_id: string | null;
  unit_id: string | null;
  unit_code: string | null;
  unit_title: string | null;
  unit_thumbnail_path: string | null;
  title: string | null;
  description: string | null;
  lesson_order: number | null;
  duration_seconds: number | null;
  is_free: boolean | null;
  thumbnail_path: string | null;
  created_at: string | null;
};

async function loadCatalogRows(): Promise<CatalogQueryRow[]> {
  const client = getServiceClient();
  const { data: courses, error: coursesError } = await client
    .from("courses")
    .select("id, title, description, language, sort_order, created_at")
    .eq("is_published", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  throwIfError(coursesError, "Failed to load courses");

  const courseRows = (courses ?? []) as Array<{
    id: string;
    title: string;
    description: string;
    language: CourseLanguage;
    sort_order: number;
    created_at: string;
  }>;
  if (courseRows.length === 0) return [];

  const courseIds = courseRows.map((row) => row.id);
  const { data: lessons, error: lessonsError } = await client
    .from("lessons")
    .select(
      "id, course_id, unit_id, title, description, lesson_order, duration_seconds, is_free, thumbnail_path, created_at, units(code, title, thumbnail_path)",
    )
    .in("course_id", courseIds)
    .eq("is_published", true)
    .eq("video_upload_status", "ready")
    .order("lesson_order", { ascending: true })
    .order("created_at", { ascending: true });
  throwIfError(lessonsError, "Failed to load lessons");

  const lessonsByCourse = new Map<
    string,
    Array<{
      id: string;
      course_id: string;
      unit_id: string | null;
      unit_code: string | null;
      unit_title: string | null;
      unit_thumbnail_path: string | null;
      title: string;
      description: string;
      lesson_order: number;
      duration_seconds: number | null;
      is_free: boolean;
      thumbnail_path: string | null;
      created_at: string;
      units: { code: string | null; title: string; thumbnail_path: string | null }[] | null;
    }>
  >();
  for (const row of (lessons ?? []) as Array<{
    id: string;
    course_id: string;
    unit_id: string | null;
    unit_code: string | null;
    unit_title: string | null;
    unit_thumbnail_path: string | null;
    title: string;
    description: string;
    lesson_order: number;
    duration_seconds: number | null;
    is_free: boolean;
    thumbnail_path: string | null;
    created_at: string;
    units: { code: string | null; title: string; thumbnail_path: string | null }[] | null;
  }>) {
    const list = lessonsByCourse.get(row.course_id) ?? [];
    list.push({
      ...row,
      unit_code: row.units?.[0]?.code ?? null,
      unit_title: row.units?.[0]?.title ?? null,
      unit_thumbnail_path: row.units?.[0]?.thumbnail_path ?? null,
    });
    lessonsByCourse.set(row.course_id, list);
  }

  const rows: CatalogQueryRow[] = [];
  for (const course of courseRows) {
    const base = {
      course_id: course.id,
      course_title: course.title,
      course_description: course.description,
      course_language: course.language,
    };
    const courseLessons = lessonsByCourse.get(course.id) ?? [];
    if (courseLessons.length === 0) {
      rows.push({
        ...base,
        lesson_id: null,
        unit_id: null,
        unit_code: null,
        unit_title: null,
        unit_thumbnail_path: null,
        title: null,
        description: null,
        lesson_order: null,
        duration_seconds: null,
        is_free: null,
        thumbnail_path: null,
        created_at: null,
      });
      continue;
    }
    for (const lesson of courseLessons) {
      rows.push({
        ...base,
        lesson_id: lesson.id,
        unit_id: lesson.unit_id,
        unit_code: lesson.unit_code,
        unit_title: lesson.unit_title,
        unit_thumbnail_path: lesson.unit_thumbnail_path,
        title: lesson.title,
        description: lesson.description,
        lesson_order: lesson.lesson_order,
        duration_seconds: lesson.duration_seconds,
        is_free: lesson.is_free,
        thumbnail_path: lesson.thumbnail_path,
        created_at: lesson.created_at,
      });
    }
  }
  return rows;
}

function mapCatalogLesson(row: CatalogQueryRow): CatalogLesson | null {
  if (!row.lesson_id || !row.title || row.lesson_order === null || row.is_free === null) {
    return null;
  }
  const isFree = row.is_free === true;

  return {
    id: row.lesson_id,
    courseId: row.course_id,
    courseTitle: row.course_title,
    courseDescription: row.course_description,
    unitId: row.unit_id ?? null,
    unitCode: row.unit_code ?? null,
    unitTitle: row.unit_title ?? null,
    unitThumbnailUrl: row.unit_thumbnail_path && row.unit_id
      ? unitThumbnailUrlFor(row.unit_id, row.unit_thumbnail_path)
      : null,
    title: row.title,
    description: row.description ?? "",
    lessonOrder: Number(row.lesson_order),
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    isFree,
    access: accessOf(isFree),
    hasThumbnail: Boolean(row.thumbnail_path),
    thumbnailUrl: thumbnailUrlFor(row.lesson_id, row.thumbnail_path),
    createdAt: row.created_at ?? "",
  };
}

/**
 * Published courses and their published lessons. Locked lesson metadata is
 * visible to guests, but nothing here contains a storage path or playback URL.
 */
export async function getPublishedCatalog(): Promise<PublicCatalog> {
  const rows = await loadCatalogRows();
  const byCourse = new Map<
    string,
    { title: string; description: string; language: CourseLanguage; lessons: CatalogLesson[] }
  >();

  for (const row of rows) {
    let course = byCourse.get(row.course_id);
    if (!course) {
      course = {
        title: row.course_title,
        description: row.course_description,
        language: row.course_language,
        lessons: [],
      };
      byCourse.set(row.course_id, course);
    }

    const lesson = mapCatalogLesson(row);
    if (lesson) {
      course.lessons.push(lesson);
    }
  }

  const courses: CatalogCourse[] = [...byCourse.entries()].map(([id, course]) => {
    const availableLessons = course.lessons.filter((lesson) => lesson.isFree).length;
    return {
      id,
      title: course.title,
      description: course.description,
      language: course.language,
      totalLessons: course.lessons.length,
      availableLessons,
      lockedLessons: course.lessons.length - availableLessons,
      lessons: course.lessons,
    };
  });

  const allLessons = courses.flatMap((course) => course.lessons);
  const freeLesson = allLessons.find((lesson) => lesson.isFree) ?? null;

  return {
    courses,
    totalPublishedLessons: allLessons.length,
    totalFreeLessons: allLessons.filter((lesson) => lesson.isFree).length,
    freeLesson,
  };
}

export async function getStudentLearningDashboard(
  locale: string,
): Promise<StudentLearningDashboard> {
  const user = await requireStudentAccess(locale);
  const client = getServiceClient();
  const [rows, { data: progressRows, error: progressError }] = await Promise.all([
    loadCatalogRows(),
    client
      .from("lesson_progress")
      .select("lesson_id, watched_seconds, completed, last_watched_at")
      .eq("student_id", user.id),
  ]);
  throwIfError(progressError, "Failed to load lesson progress");

  const progressByLesson = new Map(
    ((progressRows ?? []) as Array<{
      lesson_id: string;
      watched_seconds: number;
      completed: boolean;
      last_watched_at: string | null;
    }>).map((row) => [row.lesson_id, row]),
  );
  const courses = new Map<string, StudentCourseOverview>();

  for (const row of rows) {
    let course = courses.get(row.course_id);
    if (!course) {
      course = {
        id: row.course_id,
        title: row.course_title,
        description: row.course_description,
        language: row.course_language,
        totalLessons: 0,
        availableLessons: 0,
        lockedLessons: 0,
        completedLessons: 0,
        inProgressLessons: 0,
        progressPercent: 0,
        lessons: [],
      };
      courses.set(row.course_id, course);
    }

    const base = mapCatalogLesson(row);
    if (!base) {
      continue;
    }

    const progress = progressByLesson.get(base.id);
    const watchedSeconds = progress ? Math.max(0, Number(progress.watched_seconds)) : 0;
    const completed = progress ? progress.completed === true : false;
    const status: StudentLessonProgressStatus = completed
      ? "COMPLETED"
      : watchedSeconds > 0
        ? "IN_PROGRESS"
        : "NOT_STARTED";

    let progressPercent = 0;
    if (completed) {
      progressPercent = 100;
    } else if (watchedSeconds > 0) {
      progressPercent =
        base.durationSeconds && base.durationSeconds > 0
          ? Math.min(99, Math.max(1, Math.round((watchedSeconds / base.durationSeconds) * 100)))
          : 10;
    }

    course.lessons.push({
      ...base,
      status,
      watchedSeconds,
      completed,
      progressPercent,
      lastWatchedAt: toIso(progress?.last_watched_at),
    });

    course.totalLessons += 1;
    if (base.isFree) {
      course.availableLessons += 1;
    } else {
      course.lockedLessons += 1;
    }
    if (completed) {
      course.completedLessons += 1;
    } else if (status === "IN_PROGRESS") {
      course.inProgressLessons += 1;
    }
  }

  const courseList = [...courses.values()].map((course) => ({
    ...course,
    progressPercent:
      course.totalLessons > 0
        ? Math.round((course.completedLessons / course.totalLessons) * 100)
        : 0,
  }));

  const lessons = courseList.flatMap((course) => course.lessons);
  const completedLessons = lessons.filter((lesson) => lesson.completed).length;
  const inProgressLessons = lessons.filter((lesson) => lesson.status === "IN_PROGRESS").length;
  const availableLessons = lessons.filter((lesson) => lesson.isFree).length;
  const lockedLessons = lessons.length - availableLessons;

  const continueLesson =
    lessons
      .filter((lesson) => lesson.status === "IN_PROGRESS")
      .sort((a, b) => (b.lastWatchedAt ?? "").localeCompare(a.lastWatchedAt ?? ""))[0] ??
    lessons.find((lesson) => lesson.status !== "COMPLETED") ??
    null;

  return {
    courses: courseList,
    totalLessons: lessons.length,
    completedLessons,
    inProgressLessons,
    availableLessons,
    lockedLessons,
    overallPercent: lessons.length > 0 ? Math.round((completedLessons / lessons.length) * 100) : 0,
    continueLesson,
  };
}

/* -------------------------------------------------------------------------- */
/* Authorization / internal records                                           */
/* -------------------------------------------------------------------------- */

export async function getLessonAuthorizationRecord(
  lessonId: string,
): Promise<LessonAuthorizationRecord | null> {
  if (!isUuid(lessonId)) {
    return null;
  }

  const client = getServiceClient();
  const { data: lesson, error: lessonError } = await client
    .from("lessons")
    .select(
      `id, course_id, title, description, lesson_order, is_published, is_free,
       video_upload_status, video_storage_path, video_mime_type, video_original_name,
       video_size_bytes, duration_seconds, thumbnail_path`,
    )
    .eq("id", lessonId)
    .maybeSingle();
  throwIfError(lessonError, "Failed to load lesson");
  if (!lesson) return null;

  const row = lesson as {
    id: string;
    course_id: string;
    title: string;
    description: string;
    lesson_order: number;
    is_published: boolean;
    is_free: boolean;
    video_upload_status: VideoUploadStatus;
    video_storage_path: string | null;
    video_mime_type: string | null;
    video_original_name: string | null;
    video_size_bytes: number | null;
    duration_seconds: number | null;
    thumbnail_path: string | null;
  };

  const { data: course, error: courseError } = await client
    .from("courses")
    .select("title, description, is_published")
    .eq("id", row.course_id)
    .maybeSingle();
  throwIfError(courseError, "Failed to load course");
  if (!course) return null;

  const courseRow = course as {
    title: string;
    description: string;
    is_published: boolean;
  };

  return {
    id: row.id,
    courseId: row.course_id,
    title: row.title,
    description: row.description,
    courseTitle: courseRow.title,
    courseDescription: courseRow.description,
    lessonOrder: Number(row.lesson_order),
    isPublished: row.is_published === true,
    courseIsPublished: courseRow.is_published === true,
    isFree: row.is_free === true,
    videoStatus: row.video_upload_status === "ready" ? "ready" : "missing",
    videoStoragePath: row.video_storage_path,
    videoMimeType: row.video_mime_type,
    videoOriginalName: row.video_original_name,
    videoSizeBytes: row.video_size_bytes === null ? null : Number(row.video_size_bytes),
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    thumbnailPath: row.thumbnail_path,
  };
}

/**
 * Safe metadata for the lesson watch page. Draft/unpublished lessons are only
 * visible to administrators; published lessons (including locked ones) expose
 * metadata only — never a storage path.
 */
export async function getLessonViewMetadata(lessonId: string): Promise<LessonViewMetadata | null> {
  const record = await getLessonAuthorizationRecord(lessonId);
  if (!record) {
    return null;
  }

  const isPublished = record.isPublished && record.courseIsPublished;
  let isAdmin = false;

  if (!isPublished) {
    const user = await getCurrentUser();
    isAdmin = user?.role === "ADMIN";
    if (!isAdmin) {
      return null;
    }
  }

  return {
    id: record.id,
    courseId: record.courseId,
    courseTitle: record.courseTitle,
    courseDescription: record.courseDescription,
    title: record.title,
    description: record.description,
    lessonOrder: record.lessonOrder,
    durationSeconds: record.durationSeconds,
    isFree: record.isFree,
    access: accessOf(record.isFree),
    hasThumbnail: Boolean(record.thumbnailPath),
    thumbnailUrl: thumbnailUrlFor(record.id, record.thumbnailPath),
    isPublished: record.isPublished,
    isAdminPreview: !isPublished && isAdmin,
  };
}

/** Progress for the signed-in active student only. Other callers get null. */
export async function getStudentLessonProgress(
  lessonId: string,
): Promise<StudentLessonProgressSnapshot | null> {
  if (!isUuid(lessonId)) {
    return null;
  }

  const student = await getActiveStudent();
  if (!student) {
    return null;
  }

  const client = getServiceClient();
  const [record, { data, error }] = await Promise.all([
    getLessonAuthorizationRecord(lessonId),
    client
      .from("lesson_progress")
      .select("watched_seconds, completed")
      .eq("student_id", student.id)
      .eq("lesson_id", lessonId)
      .maybeSingle(),
  ]);
  throwIfError(error, "Failed to load lesson progress");

  if (!data) {
    return { watchedSeconds: 0, completed: false, progressPercent: 0 };
  }

  const row = data as { watched_seconds: number; completed: boolean };
  const watchedSeconds = Math.max(0, Number(row.watched_seconds));
  const completed = row.completed === true;
  const duration = record?.durationSeconds ?? null;

  return {
    watchedSeconds,
    completed,
    progressPercent: completed
      ? 100
      : duration && duration > 0
        ? Math.min(99, Math.round((watchedSeconds / duration) * 100))
        : watchedSeconds > 0
          ? 10
          : 0,
  };
}

export async function getAdminLesson(lessonId: string): Promise<AdminLesson | null> {
  await requireAdminRead();
  if (!isUuid(lessonId)) {
    return null;
  }

  const client = getServiceClient();
  const { data, error } = await client
    .from("lessons")
    .select(
      `id, course_id, unit_id, section_vocabulary, section_vocab_test, section_video,
       section_quiz, section_exam, title, description, lesson_order, duration_seconds,
       is_free, is_published, video_storage_path, video_mime_type, video_size_bytes,
       video_original_name, video_upload_status, thumbnail_path, created_at, updated_at,
       courses(title)`,
    )
    .eq("id", lessonId)
    .maybeSingle();
  throwIfError(error, "Failed to load lesson");
  if (!data) return null;

  const row = data as AdminLessonRow & {
    courses?: { title: string } | { title: string }[] | null;
  };
  const courseRelation = Array.isArray(row.courses) ? row.courses[0] : row.courses;
  return mapAdminLesson(row, courseRelation?.title ?? "");
}

/**
 * Trusted playback decision used by `/api/lessons/{id}/play`.
 * Role and status are loaded from the server-side session/DB, never the browser.
 */
export async function authorizeLessonPlayback(lessonId: string): Promise<
  | {
      allowed: true;
      record: LessonAuthorizationRecord;
      viewerRole: "guest" | "student" | "admin";
    }
  | {
      allowed: false;
      reason: "notFound" | "unpublished" | "videoMissing" | "locked";
      viewerRole: "guest" | "student" | "admin";
    }
> {
  const record = await getLessonAuthorizationRecord(lessonId);
  const user = await getCurrentUser();
  const viewerRole: "guest" | "student" | "admin" = !user
    ? "guest"
    : user.role === "ADMIN"
      ? "admin"
      : "student";

  if (!record) {
    return { allowed: false, reason: "notFound", viewerRole };
  }

  if (!record.isPublished || !record.courseIsPublished) {
    if (viewerRole !== "admin") {
      return { allowed: false, reason: "unpublished", viewerRole };
    }
  }

  if (record.videoStatus !== "ready" || !record.videoStoragePath) {
    return { allowed: false, reason: "videoMissing", viewerRole };
  }

  if (viewerRole === "admin") {
    return { allowed: true, record, viewerRole };
  }

  if (record.isFree) {
    return { allowed: true, record, viewerRole };
  }

  if (viewerRole === "student") {
    return { allowed: true, record, viewerRole };
  }

  return { allowed: false, reason: "locked", viewerRole };
}

/**
 * Thumbnails are lesson metadata: published lessons (including locked ones)
 * may show their thumbnail. Draft lessons are admin-only.
 */
export async function authorizeLessonThumbnail(
  lessonId: string,
): Promise<{ allowed: true; storagePath: string } | { allowed: false }> {
  const record = await getLessonAuthorizationRecord(lessonId);
  if (!record || !record.thumbnailPath) {
    return { allowed: false };
  }

  const user = await getCurrentUser();
  const isAdmin = user?.role === "ADMIN";

  if (!isAdmin && (!record.isPublished || !record.courseIsPublished)) {
    return { allowed: false };
  }

  return { allowed: true, storagePath: record.thumbnailPath };
}

/**
 * Thumbnails are unit/chapter metadata: published units may show their
 * thumbnail. Draft units are admin-only.
 */
export async function authorizeUnitThumbnail(
  unitId: string,
): Promise<{ allowed: true; storagePath: string } | { allowed: false }> {
  if (!isUuid(unitId)) {
    return { allowed: false };
  }

  const client = getServiceClient();
  const { data: unit, error: unitError } = await client
    .from("units")
    .select("id, thumbnail_path, is_published, course_id")
    .eq("id", unitId)
    .maybeSingle();
  throwIfError(unitError, "Failed to load unit");
  if (!unit || !unit.thumbnail_path) {
    return { allowed: false };
  }

  const row = unit as { id: string; thumbnail_path: string | null; is_published: boolean; course_id: string };

  const user = await getCurrentUser();
  const isAdmin = user?.role === "ADMIN";

  if (!isAdmin && !row.is_published) {
    return { allowed: false };
  }

  if (!row.thumbnail_path) {
    return { allowed: false };
  }

  return { allowed: true, storagePath: row.thumbnail_path };
}

/* -------------------------------------------------------------------------- */
/* Admin mutations — courses                                                   */
/* -------------------------------------------------------------------------- */

export async function createCourse(input: CourseInput): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  const data = validateCourseInput(input);
  if (!data) {
    return { ok: false, error: "validation" };
  }

  const id = randomUUID();
  const now = new Date().toISOString();

  try {
    const { error } = await getServiceClient().from("courses").insert({
      id,
      title: data.title,
      description: data.description,
      language: data.language,
      is_published: data.isPublished,
      sort_order: data.sortOrder,
      created_at: now,
      updated_at: now,
    });
    throwIfError(error, "Failed to create course");
    await writeCourseAudit(admin.id, AUDIT_ACTIONS.courseCreated, id, {
      published: data.isPublished,
    });
    return { ok: true, id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateCourse(courseId: string, input: CourseInput): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(courseId)) {
    return { ok: false, error: "notFound" };
  }

  const data = validateCourseInput(input);
  if (!data) {
    return { ok: false, error: "validation" };
  }

  try {
    if (!(await courseExists(courseId))) {
      return { ok: false, error: "notFound" };
    }
    const { data: updated, error } = await getServiceClient()
      .from("courses")
      .update({
        title: data.title,
        description: data.description,
        language: data.language,
        is_published: data.isPublished,
        sort_order: data.sortOrder,
        updated_at: new Date().toISOString(),
      })
      .eq("id", courseId)
      .select("id");
    throwIfError(error, "Failed to update course");
    if (!updated || updated.length === 0) {
      return { ok: false, error: "notFound" };
    }
    await writeCourseAudit(admin.id, AUDIT_ACTIONS.courseUpdated, courseId, {
      published: data.isPublished,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function deleteCourse(courseId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(courseId)) {
    return { ok: false, error: "notFound" };
  }

  const client = getServiceClient();
  const { data: course, error: courseError } = await client
    .from("courses")
    .select("id, thumbnail_path")
    .eq("id", courseId)
    .maybeSingle();
  throwIfError(courseError, "Failed to load course");
  if (!course) {
    return { ok: false, error: "notFound" };
  }
  const courseRow = course as { id: string; thumbnail_path: string | null };

  const { count: lessonCount, error: lessonsError } = await client
    .from("lessons")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId);
  throwIfError(lessonsError, "Failed to check course lessons");
  if (Number(lessonCount ?? 0) > 0) {
    return { ok: false, error: "hasLessons" };
  }

  if (courseRow.thumbnail_path) {
    if (!isSupabaseAdminConfigured()) {
      return { ok: false, error: "storageError" };
    }

    const removed = await deleteStorageObjects([courseRow.thumbnail_path]);
    if (!removed.ok) {
      return { ok: false, error: "storageError" };
    }
  }

  try {
    const { error } = await client.from("courses").delete().eq("id", courseId);
    throwIfError(error, "Failed to delete course");
    await writeCourseAudit(admin.id, AUDIT_ACTIONS.courseDeleted, courseId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

/* -------------------------------------------------------------------------- */
/* Admin mutations — lessons                                                  */
/* -------------------------------------------------------------------------- */

export async function createLesson(input: LessonInput): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  const data = validateLessonInput(input);
  if (!data) {
    return { ok: false, error: "validation" };
  }

  try {
    if (!(await courseExists(data.courseId))) {
      return { ok: false, error: "courseNotFound" };
    }

    if (!(await unitBelongsToCourse(data.unitId, data.courseId))) {
      return { ok: false, error: "invalidState" };
    }

    // A lesson can never be published before a verified video exists. Creation
    // always starts as a draft; publishing happens after the upload succeeds.
    const id = randomUUID();
    const now = new Date().toISOString();
    const sections: LessonSections = {
      vocabulary: data.sections?.vocabulary ?? true,
      vocabTest: data.sections?.vocabTest ?? true,
      video: data.sections?.video ?? true,
      quiz: data.sections?.quiz ?? true,
      exam: data.sections?.exam ?? true,
    };

    const { error } = await getServiceClient().from("lessons").insert({
      id,
      course_id: data.courseId,
      unit_id: data.unitId ?? null,
      title: data.title,
      description: data.description,
      lesson_order: data.lessonOrder,
      duration_seconds: data.durationSeconds,
      is_free: data.isFree,
      is_published: false,
      video_upload_status: "missing",
      section_vocabulary: sections.vocabulary,
      section_vocab_test: sections.vocabTest,
      section_video: sections.video,
      section_quiz: sections.quiz,
      section_exam: sections.exam,
      created_at: now,
      updated_at: now,
    });
    throwIfError(error, "Failed to create lesson");
    await writeLessonAudit(admin.id, AUDIT_ACTIONS.lessonCreated, id, { free: data.isFree });
    return { ok: true, id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateLesson(lessonId: string, input: LessonInput): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(lessonId)) {
    return { ok: false, error: "notFound" };
  }

  const data = validateLessonInput(input);
  if (!data) {
    return { ok: false, error: "validation" };
  }

  try {
    const existing = await getLessonAuthorizationRecord(lessonId);
    if (!existing) {
      return { ok: false, error: "notFound" };
    }

    if (!(await courseExists(data.courseId))) {
      return { ok: false, error: "courseNotFound" };
    }

    if (!(await unitBelongsToCourse(data.unitId, data.courseId))) {
      return { ok: false, error: "invalidState" };
    }

    const hasVideo = existing.videoStatus === "ready" && Boolean(existing.videoStoragePath);
    if (data.isPublished && !hasVideo) {
      return { ok: false, error: "videoRequired" };
    }

    const client = getServiceClient();
    const { data: current, error: currentError } = await client
      .from("lessons")
      .select(
        `unit_id, section_vocabulary, section_vocab_test, section_video,
         section_quiz, section_exam`,
      )
      .eq("id", lessonId)
      .maybeSingle();
    throwIfError(currentError, "Failed to load lesson structure");
    const currentRow =
      (current as {
        unit_id: string | null;
        section_vocabulary: boolean;
        section_vocab_test: boolean;
        section_video: boolean;
        section_quiz: boolean;
        section_exam: boolean;
      } | null) ?? null;

    const nextUnitId =
      data.unitId === undefined ? (currentRow?.unit_id ?? null) : (data.unitId ?? null);
    if (
      nextUnitId !== (currentRow?.unit_id ?? null) &&
      !(await unitBelongsToCourse(nextUnitId, data.courseId))
    ) {
      return { ok: false, error: "invalidState" };
    }

    const sections: LessonSections = {
      vocabulary: data.sections?.vocabulary ?? currentRow?.section_vocabulary !== false,
      vocabTest: data.sections?.vocabTest ?? currentRow?.section_vocab_test !== false,
      video: data.sections?.video ?? currentRow?.section_video !== false,
      quiz: data.sections?.quiz ?? currentRow?.section_quiz !== false,
      exam: data.sections?.exam ?? currentRow?.section_exam !== false,
    };

    const { error } = await client
      .from("lessons")
      .update({
        course_id: data.courseId,
        unit_id: nextUnitId,
        title: data.title,
        description: data.description,
        lesson_order: data.lessonOrder,
        duration_seconds: data.durationSeconds,
        is_free: data.isFree,
        is_published: data.isPublished,
        section_vocabulary: sections.vocabulary,
        section_vocab_test: sections.vocabTest,
        section_video: sections.video,
        section_quiz: sections.quiz,
        section_exam: sections.exam,
        updated_at: new Date().toISOString(),
      })
      .eq("id", lessonId);
    throwIfError(error, "Failed to update lesson");
    await writeLessonAudit(admin.id, AUDIT_ACTIONS.lessonUpdated, lessonId, {
      free: data.isFree,
      published: data.isPublished,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function setLessonAccess(lessonId: string, isFree: boolean): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(lessonId) || !(await getLessonAuthorizationRecord(lessonId))) {
    return { ok: false, error: "notFound" };
  }

  try {
    const { error } = await getServiceClient()
      .from("lessons")
      .update({ is_free: isFree === true, updated_at: new Date().toISOString() })
      .eq("id", lessonId);
    throwIfError(error, "Failed to update lesson access");
    await writeLessonAudit(admin.id, AUDIT_ACTIONS.lessonAccessChanged, lessonId, {
      free: isFree === true,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function setLessonPublication(
  lessonId: string,
  isPublished: boolean,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(lessonId)) {
    return { ok: false, error: "notFound" };
  }

  const existing = await getLessonAuthorizationRecord(lessonId);
  if (!existing) {
    return { ok: false, error: "notFound" };
  }

  const nextPublished = isPublished === true;
  const hasVideo = existing.videoStatus === "ready" && Boolean(existing.videoStoragePath);
  if (nextPublished && !hasVideo) {
    return { ok: false, error: "videoRequired" };
  }

  try {
    const { error } = await getServiceClient()
      .from("lessons")
      .update({ is_published: nextPublished, updated_at: new Date().toISOString() })
      .eq("id", lessonId);
    throwIfError(error, "Failed to update lesson publication");
    await writeLessonAudit(
      admin.id,
      nextPublished ? AUDIT_ACTIONS.lessonPublished : AUDIT_ACTIONS.lessonUnpublished,
      lessonId,
    );
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export type LessonVideoInput = {
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
};

export async function commitLessonVideo(
  lessonId: string,
  input: LessonVideoInput,
): Promise<MutationResult<{ previousPath: string | null }>> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (
    !isUuid(lessonId) ||
    !input ||
    typeof input.storagePath !== "string" ||
    !/^[A-Za-z0-9/_.-]+$/.test(input.storagePath) ||
    input.storagePath.includes("..") ||
    !["video/mp4", "video/webm"].includes(input.mimeType) ||
    !Number.isInteger(input.sizeBytes) ||
    input.sizeBytes <= 0
  ) {
    return { ok: false, error: "notFound" };
  }

  const existing = await getLessonAuthorizationRecord(lessonId);
  if (!existing) {
    return { ok: false, error: "notFound" };
  }

  const previousPath = existing.videoStoragePath;
  const originalName = textValue(input.originalName)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .slice(0, 200);

  try {
    const { error } = await getServiceClient()
      .from("lessons")
      .update({
        video_storage_path: input.storagePath,
        video_mime_type: input.mimeType,
        video_size_bytes: input.sizeBytes,
        video_original_name: originalName || null,
        video_upload_status: "ready",
        updated_at: new Date().toISOString(),
      })
      .eq("id", lessonId);
    throwIfError(error, "Failed to store lesson video");
    await writeLessonAudit(
      admin.id,
      previousPath ? AUDIT_ACTIONS.lessonVideoReplaced : AUDIT_ACTIONS.lessonVideoUploaded,
      lessonId,
      { mimeType: input.mimeType, sizeBytes: input.sizeBytes },
    );
    return { ok: true, previousPath };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export type LessonThumbnailInput = {
  storagePath: string;
};

export async function commitLessonThumbnail(
  lessonId: string,
  input: LessonThumbnailInput,
): Promise<MutationResult<{ previousPath: string | null }>> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (
    !isUuid(lessonId) ||
    !input ||
    typeof input.storagePath !== "string" ||
    !/^[A-Za-z0-9/_.-]+$/.test(input.storagePath) ||
    input.storagePath.includes("..")
  ) {
    return { ok: false, error: "notFound" };
  }

  const existing = await getLessonAuthorizationRecord(lessonId);
  if (!existing) {
    return { ok: false, error: "notFound" };
  }

  const previousPath = existing.thumbnailPath;

  try {
    const { error } = await getServiceClient()
      .from("lessons")
      .update({
        thumbnail_path: input.storagePath,
        updated_at: new Date().toISOString(),
      })
      .eq("id", lessonId);
    throwIfError(error, "Failed to store lesson thumbnail");
    await writeLessonAudit(admin.id, AUDIT_ACTIONS.lessonThumbnailUpdated, lessonId);
    return { ok: true, previousPath };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function deleteLesson(lessonId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(lessonId)) {
    return { ok: false, error: "notFound" };
  }

  const existing = await getLessonAuthorizationRecord(lessonId);
  if (!existing) {
    return { ok: false, error: "notFound" };
  }

  const client = getServiceClient();
  const paths = [existing.videoStoragePath, existing.thumbnailPath].filter(
    (value): value is string => Boolean(value),
  );

  // Unpublish first so a storage failure can never leave a published lesson
  // without its video. Then remove the private objects and finally the row.
  try {
    const { error } = await client
      .from("lessons")
      .update({ is_published: false, updated_at: new Date().toISOString() })
      .eq("id", lessonId);
    throwIfError(error, "Failed to unpublish lesson");
  } catch {
    return { ok: false, error: "unexpected" };
  }

  if (paths.length > 0) {
    if (!isSupabaseAdminConfigured()) {
      return { ok: false, error: "storageError" };
    }

    const removed = await deleteStorageObjects(paths);
    if (!removed.ok) {
      return { ok: false, error: "storageError" };
    }
  }

  try {
    const { error } = await client.from("lessons").delete().eq("id", lessonId);
    throwIfError(error, "Failed to delete lesson");
    await writeLessonAudit(admin.id, AUDIT_ACTIONS.lessonDeleted, lessonId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

const DUPLICATE_TITLE_SUFFIXES = {
  ar: " (نسخة)",
  es: " (copia)",
  fr: " (copie)",
} as const;

type DuplicateLocale = keyof typeof DUPLICATE_TITLE_SUFFIXES;

type LessonDuplicateSourceRow = {
  id: string;
  course_id: string;
  unit_id: string | null;
  section_vocabulary: boolean;
  section_vocab_test: boolean;
  section_video: boolean;
  section_quiz: boolean;
  section_exam: boolean;
  title: string;
  description: string;
  lesson_order: number;
  duration_seconds: number | null;
  is_free: boolean;
  is_published: boolean;
  video_storage_path: string | null;
  video_mime_type: string | null;
  video_size_bytes: number | null;
  video_original_name: string | null;
  video_upload_status: VideoUploadStatus;
  thumbnail_path: string | null;
};

type LessonDuplicateVideoRow = {
  id: string;
  title: string;
  description: string;
  video_storage_path: string | null;
  video_mime_type: string | null;
  duration_seconds: number | null;
  position: number;
  is_active: boolean;
  passing_score: number;
};

type LessonDuplicateQuestionRow = {
  id: string;
  lesson_id: string | null;
  video_id: string | null;
  question_type: "single" | "multiple";
  prompt: string;
  explanation_darija: string;
  explanation_spanish: string;
  category: string;
  difficulty: "easy" | "medium" | "hard";
  image_path: string | null;
  correction_video_path: string | null;
  is_published: boolean;
  position: number;
};

type LessonDuplicateOptionRow = {
  question_id: string;
  text: string;
  is_correct: boolean;
  sort_order: number;
};

type LessonDuplicateQuizRow = {
  id: string;
  title: string;
  description: string;
  passing_score: number;
  question_count: number;
  time_limit_minutes: number;
  is_published: boolean;
};

const DUPLICATE_QUESTION_COLUMNS = `id, lesson_id, video_id, question_type, prompt,
  explanation_darija, explanation_spanish, category, difficulty, image_path,
  correction_video_path, is_published, position, created_at`;

function normalizeDuplicateLocale(value: unknown): DuplicateLocale {
  return value === "es" || value === "fr" || value === "ar" ? value : "ar";
}

function duplicatedTitle(title: string, locale: DuplicateLocale) {
  const suffix = DUPLICATE_TITLE_SUFFIXES[locale];
  const trimmed = title.trim() || "?";
  const base = trimmed.slice(0, Math.max(1, MAX_TITLE - suffix.length)).trimEnd();
  return `${base || "?"}${suffix}`;
}

function storagePathExtension(path: string): string | null {
  const withoutQuery = path.split(/[?#]/, 1)[0] ?? path;
  const filename = withoutQuery.slice(withoutQuery.lastIndexOf("/") + 1);
  const dot = filename.lastIndexOf(".");
  if (dot <= 0 || dot === filename.length - 1) return null;
  const extension = filename.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{1,8}$/.test(extension) ? extension : null;
}

function duplicateVideoExtension(path: string, mimeType: string | null) {
  const extension = storagePathExtension(path);
  if (extension === "mp4" || extension === "webm") return extension;
  return mimeType === "video/webm" ? "webm" : "mp4";
}

function duplicateImageExtension(path: string) {
  const extension = storagePathExtension(path);
  if (extension === "png" || extension === "jpg" || extension === "jpeg" || extension === "webp") {
    return extension;
  }
  return "jpg";
}

function chunkItems<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/**
 * Duplicates a lesson with its full content: metadata, sections, video,
 * thumbnail, child videos, questions/options (and their stored media),
 * vocabulary links and lesson quizzes. The copy always starts as a draft and
 * gets fresh storage keys so it never shares mutable media with the source.
 */
export async function duplicateLesson(
  lessonId: string,
  locale?: string,
): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) {
    return { ok: false, error: "unauthorized" };
  }
  if (!isUuid(lessonId)) {
    return { ok: false, error: "notFound" };
  }

  const duplicateLocale = normalizeDuplicateLocale(locale);
  const client = getServiceClient();

  try {
    const { data: sourceLessonData, error: sourceLessonError } = await client
      .from("lessons")
      .select(
        `id, course_id, unit_id, section_vocabulary, section_vocab_test, section_video,
         section_quiz, section_exam, title, description, lesson_order, duration_seconds,
         is_free, is_published, video_storage_path, video_mime_type, video_size_bytes,
         video_original_name, video_upload_status, thumbnail_path`,
      )
      .eq("id", lessonId)
      .maybeSingle();
    throwIfError(sourceLessonError, "Failed to load lesson to duplicate");
    if (!sourceLessonData) {
      return { ok: false, error: "notFound" };
    }
    const source = sourceLessonData as LessonDuplicateSourceRow;

    const [videoResult, lessonQuestionResult, quizResult, vocabularyLinkResult] = await Promise.all(
      [
        client
          .from("videos")
          .select(
            `id, title, description, video_storage_path, video_mime_type, duration_seconds,
           position, is_active, passing_score`,
          )
          .eq("lesson_id", lessonId)
          .order("position", { ascending: true })
          .order("created_at", { ascending: true }),
        client
          .from("questions")
          .select(DUPLICATE_QUESTION_COLUMNS)
          .eq("lesson_id", lessonId)
          .order("position", { ascending: true })
          .order("created_at", { ascending: true }),
        client
          .from("quizzes")
          .select(
            "id, title, description, passing_score, question_count, time_limit_minutes, is_published",
          )
          .eq("lesson_id", lessonId)
          .order("created_at", { ascending: true }),
        client.from("lesson_vocabulary").select("vocabulary_id").eq("lesson_id", lessonId),
      ],
    );
    throwIfError(videoResult.error, "Failed to load lesson videos");
    throwIfError(lessonQuestionResult.error, "Failed to load lesson questions");
    throwIfError(quizResult.error, "Failed to load lesson quizzes");
    throwIfError(vocabularyLinkResult.error, "Failed to load lesson vocabulary");

    const sourceVideos = (videoResult.data ?? []) as LessonDuplicateVideoRow[];
    const sourceQuizzes = (quizResult.data ?? []) as LessonDuplicateQuizRow[];
    const vocabularyLinks = (vocabularyLinkResult.data ?? []) as Array<{
      vocabulary_id: string;
    }>;

    const questionById = new Map<string, LessonDuplicateQuestionRow>();
    for (const row of (lessonQuestionResult.data ?? []) as LessonDuplicateQuestionRow[]) {
      questionById.set(row.id, row);
    }

    const sourceVideoIds = sourceVideos.map((video) => video.id);
    for (const group of chunkItems(sourceVideoIds, 50)) {
      const { data: videoQuestionData, error: videoQuestionError } = await client
        .from("questions")
        .select(DUPLICATE_QUESTION_COLUMNS)
        .in("video_id", group)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      throwIfError(videoQuestionError, "Failed to load lesson video questions");
      for (const row of (videoQuestionData ?? []) as LessonDuplicateQuestionRow[]) {
        questionById.set(row.id, row);
      }
    }
    const sourceQuestions = Array.from(questionById.values());

    const optionsByQuestion = new Map<string, LessonDuplicateOptionRow[]>();
    for (const group of chunkItems(
      sourceQuestions.map((question) => question.id),
      80,
    )) {
      const { data: optionData, error: optionError } = await client
        .from("question_options")
        .select("question_id, text, is_correct, sort_order")
        .in("question_id", group)
        .order("sort_order", { ascending: true });
      throwIfError(optionError, "Failed to load question options");
      for (const row of (optionData ?? []) as LessonDuplicateOptionRow[]) {
        const list = optionsByQuestion.get(row.question_id) ?? [];
        list.push(row);
        optionsByQuestion.set(row.question_id, list);
      }
    }

    const quizQuestionsByQuiz = new Map<
      string,
      Array<{ question_id: string; sort_order: number }>
    >();
    const sourceQuizIds = sourceQuizzes.map((quiz) => quiz.id);
    for (const group of chunkItems(sourceQuizIds, 50)) {
      const { data: quizQuestionData, error: quizQuestionError } = await client
        .from("quiz_questions")
        .select("quiz_id, question_id, sort_order")
        .in("quiz_id", group)
        .order("sort_order", { ascending: true });
      throwIfError(quizQuestionError, "Failed to load quiz questions");
      for (const row of (quizQuestionData ?? []) as Array<{
        quiz_id: string;
        question_id: string;
        sort_order: number;
      }>) {
        const list = quizQuestionsByQuiz.get(row.quiz_id) ?? [];
        list.push({ question_id: row.question_id, sort_order: row.sort_order });
        quizQuestionsByQuiz.set(row.quiz_id, list);
      }
    }

    const newLessonId = randomUUID();
    const now = new Date().toISOString();
    const copyOperations: Array<{ fromPath: string; toPath: string }> = [];

    const videoIdMap = new Map<string, string>();
    for (const video of sourceVideos) {
      videoIdMap.set(video.id, randomUUID());
    }
    const questionIdMap = new Map<string, string>();
    for (const question of sourceQuestions) {
      questionIdMap.set(question.id, randomUUID());
    }
    const quizIdMap = new Map<string, string>();
    for (const quiz of sourceQuizzes) {
      quizIdMap.set(quiz.id, randomUUID());
    }

    let lessonVideoPath: string | null = null;
    let lessonVideoMimeType: string | null = null;
    let lessonVideoSizeBytes: number | null = null;
    let lessonVideoOriginalName: string | null = null;
    let lessonVideoStatus: VideoUploadStatus = "missing";

    if (
      source.video_upload_status === "ready" &&
      source.video_storage_path &&
      !isGoogleDriveStoragePath(source.video_storage_path)
    ) {
      lessonVideoPath = `${source.course_id}/${newLessonId}/${randomUUID()}.${duplicateVideoExtension(
        source.video_storage_path,
        source.video_mime_type,
      )}`;
      lessonVideoMimeType = source.video_mime_type;
      lessonVideoSizeBytes = source.video_size_bytes;
      lessonVideoOriginalName = source.video_original_name;
      lessonVideoStatus = "ready";
      copyOperations.push({
        fromPath: source.video_storage_path,
        toPath: lessonVideoPath,
      });
    }

    let thumbnailPath: string | null = null;
    if (source.thumbnail_path) {
      thumbnailPath = `${source.course_id}/${newLessonId}/thumb-${randomUUID()}.${duplicateImageExtension(
        source.thumbnail_path,
      )}`;
      copyOperations.push({
        fromPath: source.thumbnail_path,
        toPath: thumbnailPath,
      });
    }

    const videoRowsToInsert = sourceVideos.map((video) => {
      const id = videoIdMap.get(video.id)!;
      let nextPath: string | null = null;
      let nextMimeType: string | null = video.video_mime_type;
      if (video.video_storage_path) {
        if (isGoogleDriveStoragePath(video.video_storage_path)) {
          nextMimeType = null;
        } else {
          nextPath = `lesson-videos/${newLessonId}/${randomUUID()}.${duplicateVideoExtension(
            video.video_storage_path,
            video.video_mime_type,
          )}`;
          copyOperations.push({
            fromPath: video.video_storage_path,
            toPath: nextPath,
          });
        }
      }
      return {
        id,
        lesson_id: newLessonId,
        title: video.title,
        description: video.description,
        video_storage_path: nextPath,
        video_mime_type: nextMimeType,
        duration_seconds: video.duration_seconds,
        position: video.position,
        is_active: video.is_active,
        passing_score: video.passing_score,
        created_at: now,
        updated_at: now,
      };
    });

    const questionRowsToInsert = sourceQuestions.map((question) => {
      const id = questionIdMap.get(question.id)!;
      let imagePath: string | null = question.image_path;
      if (imagePath && !/^https?:\/\//i.test(imagePath)) {
        imagePath = `question-images/${randomUUID()}.${duplicateImageExtension(imagePath)}`;
        copyOperations.push({
          fromPath: question.image_path!,
          toPath: imagePath,
        });
      }

      let correctionPath: string | null = question.correction_video_path;
      if (
        correctionPath &&
        !/^https?:\/\//i.test(correctionPath) &&
        !isGoogleDriveStoragePath(correctionPath)
      ) {
        correctionPath = `question-corrections/${id}/${randomUUID()}.${duplicateVideoExtension(
          correctionPath,
          null,
        )}`;
        copyOperations.push({
          fromPath: question.correction_video_path!,
          toPath: correctionPath,
        });
      }

      return {
        id,
        lesson_id: question.lesson_id === lessonId ? newLessonId : null,
        video_id: question.video_id ? (videoIdMap.get(question.video_id) ?? null) : null,
        question_type: question.question_type,
        prompt: question.prompt,
        explanation_darija: question.explanation_darija,
        explanation_spanish: question.explanation_spanish,
        category: question.category,
        difficulty: question.difficulty,
        image_path: imagePath,
        correction_video_path: correctionPath,
        is_published: question.is_published,
        position: question.position,
        created_at: now,
        updated_at: now,
      };
    });

    const optionRowsToInsert = sourceQuestions.flatMap((question) => {
      const questionId = questionIdMap.get(question.id)!;
      return (optionsByQuestion.get(question.id) ?? []).map((option) => ({
        id: randomUUID(),
        question_id: questionId,
        text: option.text,
        is_correct: option.is_correct === true,
        sort_order: option.sort_order,
      }));
    });

    const vocabularyLinkRowsToInsert = vocabularyLinks.map((link) => ({
      lesson_id: newLessonId,
      vocabulary_id: link.vocabulary_id,
    }));

    const quizRowsToInsert = sourceQuizzes.map((quiz) => ({
      id: quizIdMap.get(quiz.id)!,
      title: duplicatedTitle(quiz.title, duplicateLocale),
      description: quiz.description,
      lesson_id: newLessonId,
      passing_score: quiz.passing_score,
      question_count: quiz.question_count,
      time_limit_minutes: quiz.time_limit_minutes,
      is_published: false,
      created_at: now,
      updated_at: now,
    }));

    const quizQuestionRowsToInsert = sourceQuizzes.flatMap((quiz) => {
      const quizId = quizIdMap.get(quiz.id)!;
      return (quizQuestionsByQuiz.get(quiz.id) ?? []).map((link) => ({
        quiz_id: quizId,
        question_id: questionIdMap.get(link.question_id) ?? link.question_id,
        sort_order: link.sort_order,
      }));
    });

    const copiedPaths: string[] = [];
    const cleanupCopiedStorage = async () => {
      if (copiedPaths.length === 0) return;
      await deleteStorageObjects([...copiedPaths]).catch(() => undefined);
    };

    for (const operation of copyOperations) {
      const copied = await copyStorageObject(operation);
      if (!copied.ok) {
        await cleanupCopiedStorage();
        return { ok: false, error: "storageError" };
      }
      copiedPaths.push(copied.path);
    }

    let lessonInserted = false;
    const insertedQuestionIds: string[] = [];
    const insertedQuizIds: string[] = [];

    try {
      const { error: lessonInsertError } = await client.from("lessons").insert({
        id: newLessonId,
        course_id: source.course_id,
        unit_id: source.unit_id,
        title: duplicatedTitle(source.title, duplicateLocale),
        description: source.description,
        lesson_order: source.lesson_order,
        duration_seconds: source.duration_seconds,
        is_free: source.is_free,
        is_published: false,
        video_storage_path: lessonVideoPath,
        video_mime_type: lessonVideoMimeType,
        video_size_bytes: lessonVideoSizeBytes,
        video_original_name: lessonVideoOriginalName,
        video_upload_status: lessonVideoStatus,
        thumbnail_path: thumbnailPath,
        section_vocabulary: source.section_vocabulary !== false,
        section_vocab_test: source.section_vocab_test !== false,
        section_video: source.section_video !== false,
        section_quiz: source.section_quiz !== false,
        section_exam: source.section_exam !== false,
        created_at: now,
        updated_at: now,
      });
      throwIfError(lessonInsertError, "Failed to duplicate lesson");
      lessonInserted = true;

      if (videoRowsToInsert.length > 0) {
        const { error } = await client.from("videos").insert(videoRowsToInsert);
        throwIfError(error, "Failed to duplicate lesson videos");
      }

      if (questionRowsToInsert.length > 0) {
        const { error } = await client.from("questions").insert(questionRowsToInsert);
        throwIfError(error, "Failed to duplicate lesson questions");
        insertedQuestionIds.push(...questionRowsToInsert.map((row) => row.id));
      }

      if (optionRowsToInsert.length > 0) {
        const { error } = await client.from("question_options").insert(optionRowsToInsert);
        throwIfError(error, "Failed to duplicate question options");
      }

      if (vocabularyLinkRowsToInsert.length > 0) {
        const { error } = await client.from("lesson_vocabulary").insert(vocabularyLinkRowsToInsert);
        throwIfError(error, "Failed to duplicate lesson vocabulary");
      }

      if (quizRowsToInsert.length > 0) {
        const { error } = await client.from("quizzes").insert(quizRowsToInsert);
        throwIfError(error, "Failed to duplicate lesson quizzes");
        insertedQuizIds.push(...quizRowsToInsert.map((row) => row.id));
      }

      if (quizQuestionRowsToInsert.length > 0) {
        const { error } = await client.from("quiz_questions").insert(quizQuestionRowsToInsert);
        throwIfError(error, "Failed to duplicate quiz questions");
      }

      await writeLessonAudit(admin.id, AUDIT_ACTIONS.lessonDuplicated, newLessonId, {
        sourceLessonId: lessonId,
        videos: videoRowsToInsert.length,
        questions: questionRowsToInsert.length,
        quizzes: quizRowsToInsert.length,
      });
      return { ok: true, id: newLessonId };
    } catch {
      try {
        for (const group of chunkItems(insertedQuestionIds, 50)) {
          await client.from("questions").delete().in("id", group);
        }
        for (const group of chunkItems(insertedQuizIds, 50)) {
          await client.from("quizzes").delete().in("id", group);
        }
        if (lessonInserted) {
          await client.from("lessons").delete().eq("id", newLessonId);
        }
      } catch {
        // Best-effort rollback of the partial duplicate.
      }
      await cleanupCopiedStorage();
      return { ok: false, error: "unexpected" };
    }
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

/* -------------------------------------------------------------------------- */
/* Student progress                                                           */
/* -------------------------------------------------------------------------- */

export type ProgressUpdateInput = {
  watchedSeconds: number;
  completed: boolean;
};

export type ProgressUpdateResult =
  | {
      ok: true;
      progress: { watchedSeconds: number; completed: boolean; progressPercent: number };
    }
  | { ok: false, error: "unauthorized" | "notFound" | "unexpected" };

export async function updateLessonProgress(
  lessonId: string,
  input: ProgressUpdateInput,
): Promise<ProgressUpdateResult> {
  // Student identity always comes from the verified session, never the request.
  const user = await getActiveStudent();
  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(lessonId)) {
    return { ok: false, error: "notFound" };
  }

  const record = await getLessonAuthorizationRecord(lessonId);
  if (!record || !record.isPublished || !record.courseIsPublished) {
    return { ok: false, error: "notFound" };
  }

  const rawSeconds = Number(input?.watchedSeconds);
  if (!Number.isFinite(rawSeconds) || rawSeconds < 0) {
    return { ok: false, error: "notFound" };
  }

  const maxSeconds =
    record.durationSeconds && record.durationSeconds > 0 ? record.durationSeconds : 86400;
  const watchedSeconds = Math.min(Math.floor(rawSeconds), maxSeconds, 86400);
  const completed = input?.completed === true;
  const now = new Date().toISOString();

  try {
    const client = getServiceClient();
    const { data: existing, error: existingError } = await client
      .from("lesson_progress")
      .select("watched_seconds, completed")
      .eq("student_id", user.id)
      .eq("lesson_id", lessonId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load lesson progress");

    const existingRow = existing as { watched_seconds: number; completed: boolean } | null;
    const nextSeconds = Math.max(Number(existingRow?.watched_seconds ?? 0), watchedSeconds);
    const nextCompleted = existingRow?.completed === true || completed;

    const { data: saved, error: upsertError } = await client
      .from("lesson_progress")
      .upsert(
        {
          student_id: user.id,
          lesson_id: lessonId,
          watched_seconds: nextSeconds,
          completed: nextCompleted,
          last_watched_at: now,
          updated_at: now,
        },
        { onConflict: "student_id,lesson_id" },
      )
      .select("watched_seconds, completed")
      .single();
    throwIfError(upsertError, "Failed to save lesson progress");

    const row = saved as { watched_seconds: number; completed: boolean };
    const storedSeconds = Number(row.watched_seconds);
    const storedCompleted = row.completed === true;
    const progressPercent = storedCompleted
      ? 100
      : record.durationSeconds && record.durationSeconds > 0
        ? Math.min(99, Math.round((storedSeconds / record.durationSeconds) * 100))
        : storedSeconds > 0
          ? 10
          : 0;

    return {
      ok: true,
      progress: {
        watchedSeconds: storedSeconds,
        completed: storedCompleted,
        progressPercent,
      },
    };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

/* -------------------------------------------------------------------------- */
/* Admin activity view                                                        */
/* -------------------------------------------------------------------------- */

export async function getStudentAcademyActivity(
  studentId: string,
): Promise<StudentAcademyActivity | null> {
  const admin = await getActiveAdmin();
  if (!admin || !isUuid(studentId)) {
    return null;
  }

  const client = getServiceClient();
  const { data: target, error: targetError } = await client
    .from("student_profiles")
    .select("id")
    .eq("id", studentId)
    .maybeSingle();
  throwIfError(targetError, "Failed to load student");
  if (!target) {
    return null;
  }

  const { data: courses, error: coursesError } = await client
    .from("courses")
    .select("id, title, sort_order, created_at")
    .eq("is_published", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  throwIfError(coursesError, "Failed to load courses");
  const courseRows = (courses ?? []) as Array<{
    id: string;
    title: string;
    sort_order: number;
    created_at: string;
  }>;
  const courseById = new Map(courseRows.map((row) => [row.id, row]));
  const courseIds = courseRows.map((row) => row.id);

  let lessonRows: Array<{
    id: string;
    course_id: string;
    title: string;
    duration_seconds: number | null;
    lesson_order: number;
    created_at: string;
  }> = [];
  if (courseIds.length > 0) {
    const { data: lessons, error: lessonsError } = await client
      .from("lessons")
      .select("id, course_id, title, duration_seconds, lesson_order, created_at")
      .eq("is_published", true)
      .in("course_id", courseIds);
    throwIfError(lessonsError, "Failed to load lessons");
    lessonRows = (lessons ?? []) as typeof lessonRows;
  }

  const lessonIds = lessonRows.map((row) => row.id);
  const progressByLesson = new Map<
    string,
    { watched_seconds: number; completed: boolean; last_watched_at: string | null }
  >();
  if (lessonIds.length > 0) {
    const { data: progress, error: progressError } = await client
      .from("lesson_progress")
      .select("lesson_id, watched_seconds, completed, last_watched_at")
      .eq("student_id", studentId)
      .in("lesson_id", lessonIds);
    throwIfError(progressError, "Failed to load progress");
    for (const row of (progress ?? []) as Array<{
      lesson_id: string;
      watched_seconds: number;
      completed: boolean;
      last_watched_at: string | null;
    }>) {
      progressByLesson.set(row.lesson_id, row);
    }
  }

  const sortedLessons = [...lessonRows].sort((a, b) => {
    const courseA = courseById.get(a.course_id)!;
    const courseB = courseById.get(b.course_id)!;
    return (
      Number(courseA.sort_order) - Number(courseB.sort_order) ||
      String(courseA.created_at).localeCompare(String(courseB.created_at)) ||
      Number(a.lesson_order) - Number(b.lesson_order) ||
      String(a.created_at).localeCompare(String(b.created_at))
    );
  });

  const lessons = sortedLessons.map((row) => {
    const progress = progressByLesson.get(row.id);
    return {
      id: row.id,
      title: row.title,
      courseTitle: courseById.get(row.course_id)?.title ?? "",
      durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
      watchedSeconds: Number(progress?.watched_seconds ?? 0),
      completed: progress?.completed === true,
      lastWatchedAt: toIso(progress?.last_watched_at),
    };
  });

  const completedLessons = lessons.filter((lesson) => lesson.completed).length;
  const inProgressLessons = lessons.filter(
    (lesson) => !lesson.completed && lesson.watchedSeconds > 0,
  ).length;

  return {
    totalLessons: lessons.length,
    completedLessons,
    inProgressLessons,
    progressPercent: lessons.length > 0 ? Math.round((completedLessons / lessons.length) * 100) : 0,
    lessons,
  };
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

/* -------------------------------------------------------------------------- */
/* Admin content organisation: units, reordering, sections, video library      */
/* -------------------------------------------------------------------------- */

export type UnitInput = {
  courseId: string;
  title: string;
  description: string;
  sortOrder: number | string;
  isPublished: boolean;
};

export type AdminUnit = {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description: string;
  sortOrder: number;
  isPublished: boolean;
  lessonCount: number;
  hasThumbnail: boolean;
  createdAt: string;
  updatedAt: string;
};

export async function listAdminUnits(courseId?: string): Promise<AdminUnit[]> {
  await requireAdminRead();
  const client = getServiceClient();
  let unitsQuery = client
    .from("units")
    .select("id, course_id, title, description, sort_order, is_published, thumbnail_path, created_at, updated_at");
  if (courseId && isUuid(courseId)) {
    unitsQuery = unitsQuery.eq("course_id", courseId);
  } else if (courseId) {
    return [];
  }

  const [
    { data: units, error: unitsError },
    { data: courses, error: coursesError },
    { data: lessons, error: lessonsError },
  ] = await Promise.all([
    unitsQuery,
    client.from("courses").select("id, title, sort_order, created_at"),
    client.from("lessons").select("unit_id"),
  ]);
  throwIfError(unitsError, "Failed to load units");
  throwIfError(coursesError, "Failed to load courses");
  throwIfError(lessonsError, "Failed to load lessons");

  const courseById = new Map(
    ((courses ?? []) as Array<{
      id: string;
      title: string;
      sort_order: number;
      created_at: string;
    }>).map((row) => [row.id, row]),
  );
  const lessonCounts = new Map<string, number>();
  for (const row of (lessons ?? []) as Array<{ unit_id: string | null }>) {
    if (!row.unit_id) continue;
    lessonCounts.set(row.unit_id, (lessonCounts.get(row.unit_id) ?? 0) + 1);
  }

  return ((units ?? []) as Array<{
    id: string;
    course_id: string;
    title: string;
    description: string;
    sort_order: number;
    is_published: boolean;
    thumbnail_path: string | null;
    created_at: string;
    updated_at: string;
  }>)
    .filter((row) => courseById.has(row.course_id))
    .sort((a, b) => {
      const courseA = courseById.get(a.course_id)!;
      const courseB = courseById.get(b.course_id)!;
      return (
        Number(courseA.sort_order) - Number(courseB.sort_order) ||
        String(courseA.created_at).localeCompare(String(courseB.created_at)) ||
        Number(a.sort_order) - Number(b.sort_order) ||
        String(a.created_at).localeCompare(String(b.created_at))
      );
    })
    .map((row) => ({
      id: row.id,
      courseId: row.course_id,
      courseTitle: courseById.get(row.course_id)!.title,
      title: row.title,
      description: row.description,
      sortOrder: Number(row.sort_order),
      isPublished: row.is_published === true,
      hasThumbnail: Boolean(row.thumbnail_path),
      lessonCount: lessonCounts.get(row.id) ?? 0,
      createdAt: toIsoRequired(row.created_at),
      updatedAt: toIsoRequired(row.updated_at),
    }));
}

function validateUnitInput(raw: UnitInput) {
  const title = textValue(raw?.title);
  const description = textValue(raw?.description);
  const courseId = textValue(raw?.courseId);
  const rawOrder = (raw as { sortOrder?: unknown })?.sortOrder;
  const sortOrder =
    rawOrder === undefined || rawOrder === null || rawOrder === ""
      ? 0
      : integerValue(rawOrder, 0, MAX_ORDER);

  if (
    title.length < 2 ||
    title.length > MAX_TITLE ||
    description.length > MAX_DESCRIPTION ||
    !isUuid(courseId) ||
    sortOrder === null
  ) {
    return null;
  }
  return { title, description, courseId, sortOrder, isPublished: raw.isPublished === true };
}

export async function createUnit(input: UnitInput): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  const data = validateUnitInput(input);
  if (!data) return { ok: false, error: "validation" };

  try {
    if (!(await courseExists(data.courseId))) return { ok: false, error: "courseNotFound" };

    const id = randomUUID();
    const now = new Date().toISOString();
    const { error } = await getServiceClient().from("units").insert({
      id,
      course_id: data.courseId,
      title: data.title,
      description: data.description,
      sort_order: data.sortOrder,
      is_published: data.isPublished,
      created_at: now,
      updated_at: now,
    });
    throwIfError(error, "Failed to create unit");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.unitCreated, "unit", id, {
      courseId: data.courseId,
    });
    return { ok: true, id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateUnit(unitId: string, input: UnitInput): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(unitId)) return { ok: false, error: "notFound" };
  const data = validateUnitInput(input);
  if (!data) return { ok: false, error: "validation" };

  try {
    const client = getServiceClient();
    const { data: existing, error: existingError } = await client
      .from("units")
      .select("id, course_id")
      .eq("id", unitId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load unit");
    if (!existing) return { ok: false, error: "notFound" };
    const existingRow = existing as { id: string; course_id: string };

    if (data.courseId !== existingRow.course_id) {
      // Moving a unit across courses would orphan the course/lesson relation:
      // detach lessons first via the lesson editor.
      const { count: lessonCount, error: lessonError } = await client
        .from("lessons")
        .select("id", { count: "exact", head: true })
        .eq("unit_id", unitId);
      throwIfError(lessonError, "Failed to count unit lessons");
      if (Number(lessonCount ?? 0) > 0) return { ok: false, error: "hasLessons" };
      if (!(await courseExists(data.courseId))) {
        return { ok: false, error: "courseNotFound" };
      }
    }

    const { error } = await client
      .from("units")
      .update({
        course_id: data.courseId,
        title: data.title,
        description: data.description,
        sort_order: data.sortOrder,
        is_published: data.isPublished,
        updated_at: new Date().toISOString(),
      })
      .eq("id", unitId);
    throwIfError(error, "Failed to update unit");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.unitUpdated, "unit", unitId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function commitUnitThumbnail(
  unitId: string,
  input: { storagePath: string },
): Promise<MutationResult<{ previousPath: string | null }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (
    !isUuid(unitId) ||
    !input ||
    typeof input.storagePath !== "string" ||
    !/^[A-Za-z0-9/_.-]+$/.test(input.storagePath) ||
    input.storagePath.includes("..")
  ) {
    return { ok: false, error: "notFound" };
  }
  try {
    const client = getServiceClient();
    const { data: row, error: rowError } = await client
      .from("units")
      .select("thumbnail_path")
      .eq("id", unitId)
      .maybeSingle();
    throwIfError(rowError, "Failed to load unit");
    if (!row) return { ok: false, error: "notFound" };
    const previousPath =
      (row as { thumbnail_path: string | null }).thumbnail_path ?? null;
    const { error } = await client
      .from("units")
      .update({
        thumbnail_path: input.storagePath,
        updated_at: new Date().toISOString(),
      })
      .eq("id", unitId);
    throwIfError(error, "Failed to store unit thumbnail");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.unitUpdated, "unit", unitId, {
      thumbnailUpdated: true,
    });
    return { ok: true, previousPath };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function removeUnitThumbnail(unitId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(unitId)) return { ok: false, error: "notFound" };

  try {
    const client = getServiceClient();
    const { data: row, error: rowError } = await client
      .from("units")
      .select("thumbnail_path")
      .eq("id", unitId)
      .maybeSingle();
    throwIfError(rowError, "Failed to load unit");
    if (!row) return { ok: false, error: "notFound" };
    const previousPath =
      (row as { thumbnail_path: string | null }).thumbnail_path ?? null;
    if (previousPath) {
      if (!isSupabaseAdminConfigured()) {
        return { ok: false, error: "storageError" };
      }
      const removed = await deleteStorageObjects([previousPath]);
      if (!removed.ok) {
        return { ok: false, error: "storageError" };
      }
    }
    const { error } = await client
      .from("units")
      .update({
        thumbnail_path: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", unitId);
    throwIfError(error, "Failed to remove unit thumbnail");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.unitUpdated, "unit", unitId, {
      thumbnailRemoved: true,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function deleteUnit(unitId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(unitId)) return { ok: false, error: "notFound" };

  try {
    const client = getServiceClient();
    const { data: existing, error: existingError } = await client
      .from("units")
      .select("id")
      .eq("id", unitId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load unit");
    if (!existing) return { ok: false, error: "notFound" };

    const { error: detachError } = await client
      .from("lessons")
      .update({ unit_id: null })
      .eq("unit_id", unitId);
    throwIfError(detachError, "Failed to detach unit lessons");
    const { error } = await client.from("units").delete().eq("id", unitId);
    throwIfError(error, "Failed to delete unit");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.unitDeleted, "unit", unitId);
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function reorderUnits(
  courseId: string,
  orderedIds: string[],
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(courseId) || !Array.isArray(orderedIds)) {
    return { ok: false, error: "validation" };
  }
  const ids = orderedIds.map(String);
  if (ids.length > 500 || new Set(ids).size !== ids.length || !ids.every(isUuid)) {
    return { ok: false, error: "validation" };
  }

  try {
    const client = getServiceClient();
    const { data: existing, error: existingError } = await client
      .from("units")
      .select("id")
      .eq("course_id", courseId);
    throwIfError(existingError, "Failed to load units");
    const existingIds = ((existing ?? []) as Array<{ id: string }>).map((row) => row.id);
    if (existingIds.length !== ids.length || existingIds.some((id) => !ids.includes(id))) {
      return { ok: false, error: "validation" };
    }

    const now = new Date().toISOString();
    for (let index = 0; index < ids.length; index += 1) {
      const { error } = await client
        .from("units")
        .update({ sort_order: index, updated_at: now })
        .eq("id", ids[index]);
      throwIfError(error, "Failed to reorder units");
    }
    await writeAuditLog(admin.id, AUDIT_ACTIONS.unitReordered, "course", courseId, {
      count: ids.length,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function reorderCourses(orderedIds: string[]): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!Array.isArray(orderedIds)) return { ok: false, error: "validation" };
  const ids = orderedIds.map(String);
  if (ids.length > 500 || new Set(ids).size !== ids.length || !ids.every(isUuid)) {
    return { ok: false, error: "validation" };
  }

  try {
    const client = getServiceClient();
    const { data: existing, error: existingError } = await client.from("courses").select("id");
    throwIfError(existingError, "Failed to load courses");
    const existingIds = ((existing ?? []) as Array<{ id: string }>).map((row) => row.id);
    if (existingIds.length !== ids.length || existingIds.some((id) => !ids.includes(id))) {
      return { ok: false, error: "validation" };
    }

    const now = new Date().toISOString();
    for (let index = 0; index < ids.length; index += 1) {
      const { error } = await client
        .from("courses")
        .update({ sort_order: index, updated_at: now })
        .eq("id", ids[index]);
      throwIfError(error, "Failed to reorder courses");
    }
    await writeAuditLog(admin.id, AUDIT_ACTIONS.courseReordered, "course", null, {
      count: ids.length,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function reorderLessons(
  courseId: string,
  orderedIds: string[],
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(courseId) || !Array.isArray(orderedIds)) {
    return { ok: false, error: "validation" };
  }
  const ids = orderedIds.map(String);
  if (ids.length > 1000 || new Set(ids).size !== ids.length || !ids.every(isUuid)) {
    return { ok: false, error: "validation" };
  }

  try {
    const client = getServiceClient();
    const { data: existing, error: existingError } = await client
      .from("lessons")
      .select("id")
      .eq("course_id", courseId);
    throwIfError(existingError, "Failed to load lessons");
    const existingIds = ((existing ?? []) as Array<{ id: string }>).map((row) => row.id);
    if (existingIds.length !== ids.length || existingIds.some((id) => !ids.includes(id))) {
      return { ok: false, error: "validation" };
    }

    const now = new Date().toISOString();
    for (let index = 0; index < ids.length; index += 1) {
      const { error } = await client
        .from("lessons")
        .update({ lesson_order: index, updated_at: now })
        .eq("id", ids[index]);
      throwIfError(error, "Failed to reorder lessons");
    }
    await writeAuditLog(admin.id, AUDIT_ACTIONS.lessonReordered, "course", courseId, {
      count: ids.length,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateLessonStructure(
  lessonId: string,
  input: { unitId?: string | null; sections?: Partial<LessonSections> },
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(lessonId)) return { ok: false, error: "notFound" };

  try {
    const client = getServiceClient();
    const { data: existing, error: existingError } = await client
      .from("lessons")
      .select(
        `course_id, unit_id, section_vocabulary, section_vocab_test, section_video,
         section_quiz, section_exam`,
      )
      .eq("id", lessonId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load lesson");
    if (!existing) return { ok: false, error: "notFound" };
    const existingRow = existing as {
      course_id: string;
      unit_id: string | null;
      section_vocabulary: boolean;
      section_vocab_test: boolean;
      section_video: boolean;
      section_quiz: boolean;
      section_exam: boolean;
    };

    const rawUnit = input?.unitId;
    if (rawUnit !== undefined && rawUnit !== null && rawUnit !== "" && !isUuid(rawUnit)) {
      return { ok: false, error: "validation" };
    }
    const nextUnitId =
      rawUnit === undefined ? existingRow.unit_id : rawUnit === "" || rawUnit === null ? null : rawUnit;
    if (nextUnitId && !(await unitBelongsToCourse(nextUnitId, existingRow.course_id))) {
      return { ok: false, error: "validation" };
    }

    const sections = input?.sections ?? {};
    const next = {
      vocabulary:
        sections.vocabulary === undefined
          ? existingRow.section_vocabulary !== false
          : sections.vocabulary === true,
      vocabTest:
        sections.vocabTest === undefined
          ? existingRow.section_vocab_test !== false
          : sections.vocabTest === true,
      video:
        sections.video === undefined
          ? existingRow.section_video !== false
          : sections.video === true,
      quiz:
        sections.quiz === undefined
          ? existingRow.section_quiz !== false
          : sections.quiz === true,
      exam:
        sections.exam === undefined
          ? existingRow.section_exam !== false
          : sections.exam === true,
    };

    const { error } = await client
      .from("lessons")
      .update({
        unit_id: nextUnitId,
        section_vocabulary: next.vocabulary,
        section_vocab_test: next.vocabTest,
        section_video: next.video,
        section_quiz: next.quiz,
        section_exam: next.exam,
        updated_at: new Date().toISOString(),
      })
      .eq("id", lessonId);
    throwIfError(error, "Failed to update lesson structure");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.lessonUpdated, "lesson", lessonId, {
      structure: true,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

/** Removes the stored video; the lesson is always unpublished first. */
export async function removeLessonVideo(
  lessonId: string,
): Promise<MutationResult<{ previousPath: string | null }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(lessonId)) return { ok: false, error: "notFound" };
  const existing = await getLessonAuthorizationRecord(lessonId);
  if (!existing) return { ok: false, error: "notFound" };
  if (existing.videoStatus !== "ready" || !existing.videoStoragePath) {
    return { ok: false, error: "notFound" };
  }
  if (!isSupabaseAdminConfigured()) {
    return { ok: false, error: "storageError" };
  }

  const previousPath = existing.videoStoragePath;
  try {
    const { error } = await getServiceClient()
      .from("lessons")
      .update({
        is_published: false,
        video_storage_path: null,
        video_mime_type: null,
        video_size_bytes: null,
        video_original_name: null,
        video_upload_status: "missing",
        updated_at: new Date().toISOString(),
      })
      .eq("id", lessonId);
    throwIfError(error, "Failed to remove lesson video");
  } catch {
    return { ok: false, error: "unexpected" };
  }

  const removed = await deleteStorageObjects([previousPath]);
  await writeLessonAudit(admin.id, AUDIT_ACTIONS.lessonVideoRemoved, lessonId);
  if (!removed.ok) {
    return { ok: false, error: "storageError" };
  }
  return { ok: true, previousPath };
}

export async function commitCourseThumbnail(
  courseId: string,
  input: { storagePath: string },
): Promise<MutationResult<{ previousPath: string | null }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (
    !isUuid(courseId) ||
    !input ||
    typeof input.storagePath !== "string" ||
    !/^[A-Za-z0-9/_.-]+$/.test(input.storagePath) ||
    input.storagePath.includes("..")
  ) {
    return { ok: false, error: "notFound" };
  }
  try {
    const client = getServiceClient();
    const { data: row, error: rowError } = await client
      .from("courses")
      .select("thumbnail_path")
      .eq("id", courseId)
      .maybeSingle();
    throwIfError(rowError, "Failed to load course");
    if (!row) return { ok: false, error: "notFound" };
    const previousPath =
      (row as { thumbnail_path: string | null }).thumbnail_path ?? null;
    const { error } = await client
      .from("courses")
      .update({
        thumbnail_path: input.storagePath,
        updated_at: new Date().toISOString(),
      })
      .eq("id", courseId);
    throwIfError(error, "Failed to store course thumbnail");
    await writeCourseAudit(admin.id, AUDIT_ACTIONS.courseThumbnailUpdated, courseId);
    return { ok: true, previousPath };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function removeCourseThumbnail(courseId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(courseId)) return { ok: false, error: "notFound" };

  try {
    const client = getServiceClient();
    const { data: row, error: rowError } = await client
      .from("courses")
      .select("thumbnail_path")
      .eq("id", courseId)
      .maybeSingle();
    throwIfError(rowError, "Failed to load course");
    if (!row) return { ok: false, error: "notFound" };
    const thumbnailPath = (row as { thumbnail_path: string | null }).thumbnail_path;
    if (!thumbnailPath) return { ok: true };
    if (!isSupabaseAdminConfigured()) return { ok: false, error: "storageError" };

    const { error } = await client
      .from("courses")
      .update({ thumbnail_path: null, updated_at: new Date().toISOString() })
      .eq("id", courseId);
    throwIfError(error, "Failed to remove course thumbnail");
    const removed = await deleteStorageObjects([thumbnailPath]);
    if (!removed.ok) return { ok: false, error: "storageError" };
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function getCourseThumbnailAuthorization(
  courseId: string,
): Promise<{ allowed: true; storagePath: string } | { allowed: false; isPublished: boolean }> {
  if (!isUuid(courseId)) return { allowed: false, isPublished: false };

  const client = getServiceClient();
  const { data: row, error } = await client
    .from("courses")
    .select("thumbnail_path, is_published")
    .eq("id", courseId)
    .maybeSingle();
  if (error) return { allowed: false, isPublished: false };
  if (!row) return { allowed: false, isPublished: false };
  const course = row as { thumbnail_path: string | null; is_published: boolean };
  if (!course.thumbnail_path) return { allowed: false, isPublished: course.is_published === true };
  if (course.is_published !== true) {
    // Draft course thumbnails are visible only to signed-in admins.
    const admin = await getActiveAdmin().catch(() => null);
    if (!admin) return { allowed: false, isPublished: false };
  }
  return {
    allowed: true,
    storagePath: course.thumbnail_path,
  };
}
