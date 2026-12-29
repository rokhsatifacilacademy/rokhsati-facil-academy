import "server-only";

import { randomUUID } from "node:crypto";

import { getActiveAdmin, getActiveStudent } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { AUDIT_ACTIONS, type AuditAction, writeAuditLog } from "@/lib/data/audit";
import { getServiceClient, isUuid, throwIfError, toIso, toIsoRequired } from "@/lib/supabase/data";
import { createSignedStorageUrl, deleteStorageObjects } from "@/lib/supabase/storage";

export type VideoProgressStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";

export type VideoProgress = {
  videoId: string;
  lastPosition: number;
  watchedSeconds: number;
  completed: boolean;
  progressPercent: number;
  completedAt: string | null;
};

export type Video = {
  id: string;
  lessonId: string;
  title: string;
  description: string;
  durationSeconds: number | null;
  position: number;
  isActive: boolean;
  passingScore: number;
};

export type VideoLesson = {
  id: string;
  courseId: string;
  courseTitle: string;
  slug: string | null;
  title: string;
  description: string;
  lessonOrder: number;
  durationSeconds: number | null;
  isFree: boolean;
  isPublished: boolean;
  thumbnailUrl: string | null;
};

export type VideoLessonDetail = {
  lesson: VideoLesson;
  courseId: string;
  videos: Video[];
  progressByVideo: Map<string, VideoProgress>;
  currentVideo: Video | null;
  previousLesson: VideoLesson | null;
  nextLesson: VideoLesson | null;
  allVideosCompleted: boolean;
};

type VideoRow = {
  id: string;
  lesson_id: string;
  title: string;
  description: string;
  video_storage_path: string | null;
  video_mime_type: string | null;
  duration_seconds: number | null;
  position: number;
  is_active: boolean;
  passing_score: number;
  created_at: string;
  updated_at: string;
};

type SiblingLessonRow = {
  id: string;
  title: string;
  lesson_order: number;
  slug: string | null;
  is_published: boolean;
  thumbnail_path: string | null;
};

type ProgressRow = {
  video_id: string;
  last_position: number;
  watched_seconds: number;
  completed: boolean;
  completed_at: string | null;
  duration_seconds: number | null;
  updated_at: string;
};

function videoProgressPercent(durationSeconds: number | null, watchedSeconds: number): number {
  if (!durationSeconds || durationSeconds <= 0) {
    return watchedSeconds > 0 ? 10 : 0;
  }
  return Math.min(100, Math.max(0, Math.round((watchedSeconds / durationSeconds) * 100)));
}

function mapVideo(row: VideoRow): Video {
  return {
    id: row.id,
    lessonId: row.lesson_id,
    title: row.title,
    description: row.description,
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    position: Number(row.position),
    isActive: row.is_active === true,
    passingScore: Number(row.passing_score ?? 70),
  };
}

function mapVideoLesson(row: {
  id: string;
  course_id: string;
  course_title: string;
  slug: string | null;
  title: string;
  description: string;
  lesson_order: number;
  duration_seconds: number | null;
  is_free: boolean;
  is_published: boolean;
  thumbnail_path: string | null;
}): VideoLesson {
  return {
    id: row.id,
    courseId: row.course_id,
    courseTitle: row.course_title,
    slug: row.slug ?? null,
    title: row.title,
    description: row.description,
    lessonOrder: Number(row.lesson_order),
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    isFree: row.is_free === true,
    isPublished: row.is_published === true,
    thumbnailUrl: row.thumbnail_path ? `/api/lessons/${encodeURIComponent(row.id)}/thumbnail` : null,
  };
}

/**
 * Loads a video-driven lesson by its public slug, together with its ordered
 * videos, the signed-in student's progress on each video and the adjacent
 * lessons in the same course.
 *
 * Only published lessons in published courses are visible to students.
 * Administrators may also preview draft lessons.
 */
export async function getVideoLessonBySlug(
  locale: string,
  slug: string,
  currentVideoId: string | null = null,
): Promise<VideoLessonDetail | null> {
  const user = await getCurrentUser();
  const viewerRole = !user ? "guest" : user.role === "ADMIN" ? "admin" : "student";

  const client = getServiceClient();

  const { data: lessonRow, error: lessonError } = await client
    .from("lessons")
    .select(
      `id, course_id, slug, title, description, lesson_order, duration_seconds,
       is_free, is_published, thumbnail_path, courses(title, is_published)`,
    )
    .eq("slug", slug)
    .maybeSingle();
  throwIfError(lessonError, "Failed to load lesson");

  if (!lessonRow) return null;

  const lesson = lessonRow as unknown as {
    id: string;
    course_id: string;
    slug: string | null;
    title: string;
    description: string;
    lesson_order: number;
    duration_seconds: number | null;
    is_free: boolean;
    is_published: boolean;
    thumbnail_path: string | null;
    courses?: { title: string; is_published: boolean } | Array<{ title: string; is_published: boolean }> | null;
  };

  const courseRelation = lesson.courses;
  const courseTitle = Array.isArray(courseRelation) ? courseRelation[0]?.title : courseRelation?.title;
  const courseIsPublished = Array.isArray(courseRelation)
    ? courseRelation[0]?.is_published === true
    : courseRelation?.is_published === true;
  const lessonIsPublished = lesson.is_published === true;

  if (!lessonIsPublished || !courseIsPublished) {
    if (viewerRole !== "admin") return null;
  }

  const lessonId = lesson.id;

  const [{ data: videoRows, error: videoError }, { data: siblingRows, error: siblingError }] =
    await Promise.all([
      client
        .from("videos")
        .select(
          "id, lesson_id, title, description, duration_seconds, position, is_active, passing_score, created_at, updated_at",
        )
        .eq("lesson_id", lessonId)
        .eq("is_active", true)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true }),
      client
        .from("lessons")
        .select("id, course_id, title, lesson_order, slug, is_published, thumbnail_path")
        .eq("course_id", lesson.course_id)
        .eq("is_published", true)
        .order("lesson_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);
  throwIfError(videoError, "Failed to load videos");
  throwIfError(siblingError, "Failed to load sibling lessons");

  const videos = ((videoRows ?? []) as VideoRow[]).map(mapVideo);
  const videoIds = videos.map((video) => video.id);

  const student = viewerRole === "student" ? user : null;
  const progressByVideo = new Map<string, VideoProgress>();
  if (student && videoIds.length > 0) {
    const { data: progressRows, error: progressError } = await client
      .from("video_progress")
      .select(
        "video_id, last_position, watched_seconds, completed, completed_at, duration_seconds, updated_at",
      )
      .eq("student_id", student.id)
      .in("video_id", videoIds);
    throwIfError(progressError, "Failed to load video progress");

    for (const row of (progressRows ?? []) as ProgressRow[]) {
      progressByVideo.set(row.video_id, {
        videoId: row.video_id,
        lastPosition: Math.max(0, Number(row.last_position)),
        watchedSeconds: Math.max(0, Number(row.watched_seconds)),
        completed: row.completed === true,
        progressPercent: videoProgressPercent(
          row.duration_seconds ?? null,
          Math.max(0, Number(row.watched_seconds)),
        ),
        completedAt: toIso(row.completed_at),
      });
    }
  }

  const currentVideo = resolveCurrentVideo(videos, progressByVideo, currentVideoId);
  const allVideosCompleted = videos.length > 0 && videos.every((video) => {
    const progress = progressByVideo.get(video.id);
    return progress ? progress.completed : false;
  });

  const siblingList = (siblingRows ?? []) as SiblingLessonRow[];
  const siblingById = new Map<string, SiblingLessonRow>(
    siblingList.map((row) => [row.id, row]),
  );
  const orderedLessonIds = siblingList.map((row) => row.id);
  const currentIndex = orderedLessonIds.indexOf(lessonId);
  const mapSibling = (row: SiblingLessonRow): VideoLesson => ({
    id: row.id,
    courseId: lesson.course_id,
    courseTitle: courseTitle ?? "",
    slug: row.slug ?? null,
    title: row.title,
    description: "",
    lessonOrder: Number(row.lesson_order),
    durationSeconds: null,
    isFree: false,
    isPublished: row.is_published === true,
    thumbnailUrl: row.thumbnail_path ? `/api/lessons/${encodeURIComponent(row.id)}/thumbnail` : null,
  });

  const previousLesson =
    currentIndex > 0 ? mapSibling(siblingById.get(orderedLessonIds[currentIndex - 1])!) : null;
  const nextLesson =
    currentIndex >= 0 && currentIndex < orderedLessonIds.length - 1
      ? mapSibling(siblingById.get(orderedLessonIds[currentIndex + 1])!)
      : null;

  return {
    lesson: mapVideoLesson({
      ...lesson,
      course_title: courseTitle ?? "",
    }),
    courseId: lesson.course_id,
    videos,
    progressByVideo,
    currentVideo,
    previousLesson,
    nextLesson,
    allVideosCompleted,
  };
}

function resolveCurrentVideo(
  videos: Video[],
  progressByVideo: Map<string, VideoProgress>,
  requestedVideoId: string | null,
): Video | null {
  if (videos.length === 0) return null;

  if (requestedVideoId) {
    const requested = videos.find((video) => video.id === requestedVideoId);
    if (requested) return requested;
  }

  const firstIncomplete = videos.find((video) => {
    const progress = progressByVideo.get(video.id);
    return !progress || progress.completed !== true;
  });
  return firstIncomplete ?? videos[0];
}

export type VideoPlaybackDecision = {
  allowed: true;
  video: Video;
  lesson: VideoLesson;
  signedUrl: string;
  viewerRole: "guest" | "student" | "admin";
} | {
  allowed: false;
  reason: "notFound" | "unpublished" | "videoMissing" | "locked";
  viewerRole: "guest" | "student" | "admin";
};

export async function authorizeVideoPlayback(
  videoId: string,
): Promise<VideoPlaybackDecision> {
  if (!isUuid(videoId)) {
    return { allowed: false, reason: "notFound", viewerRole: "guest" };
  }

  const user = await getCurrentUser();
  const viewerRole: "guest" | "student" | "admin" = !user
    ? "guest"
    : user.role === "ADMIN"
      ? "admin"
      : "student";

  const client = getServiceClient();
  const { data: videoRow, error: videoError } = await client
    .from("videos")
    .select(
      "id, lesson_id, title, description, video_storage_path, video_mime_type, duration_seconds, position, is_active, passing_score",
    )
    .eq("id", videoId)
    .maybeSingle();
  throwIfError(videoError, "Failed to load video");
  if (!videoRow) {
    return { allowed: false, reason: "notFound", viewerRole };
  }

  const video = mapVideo(videoRow as VideoRow);

  const { data: lessonRow, error: lessonError } = await client
    .from("lessons")
    .select("id, course_id, is_published, is_free")
    .eq("id", video.lessonId)
    .maybeSingle();
  throwIfError(lessonError, "Failed to load lesson");
  if (!lessonRow) {
    return { allowed: false, reason: "notFound", viewerRole };
  }

  const lesson = lessonRow as { id: string; course_id: string; is_published: boolean; is_free: boolean };

  const { data: courseRow, error: courseError } = await client
    .from("courses")
    .select("is_published")
    .eq("id", lesson.course_id)
    .maybeSingle();
  throwIfError(courseError, "Failed to load course");
  if (!courseRow) {
    return { allowed: false, reason: "notFound", viewerRole };
  }

  const isPublished = lesson.is_published === true && courseRow.is_published === true;
  if (!isPublished && viewerRole !== "admin") {
    return { allowed: false, reason: "unpublished", viewerRole };
  }

  const lessonView: VideoLesson = {
    id: lesson.id,
    courseId: lesson.course_id,
    courseTitle: "",
    slug: null,
    title: "",
    description: "",
    lessonOrder: 0,
    durationSeconds: null,
    isFree: lesson.is_free === true,
    isPublished: lesson.is_published === true,
    thumbnailUrl: null,
  };

  if (!videoRow.video_storage_path) {
    return { allowed: false, reason: "videoMissing", viewerRole };
  }

  const signed = await createSignedStorageUrl(videoRow.video_storage_path);
  if (!signed.ok) {
    return { allowed: false, reason: "videoMissing", viewerRole };
  }

  if (viewerRole === "admin") {
    return { allowed: true, video, lesson: lessonView, signedUrl: signed.signedUrl, viewerRole };
  }

  if (lesson.is_free === true) {
    return { allowed: true, video, lesson: lessonView, signedUrl: signed.signedUrl, viewerRole };
  }

  if (viewerRole === "student") {
    return { allowed: true, video, lesson: lessonView, signedUrl: signed.signedUrl, viewerRole };
  }

  return { allowed: false, reason: "locked", viewerRole };
}

export type VideoProgressResult =
  | { ok: true; progress: VideoProgress }
  | { ok: false, error: "unauthorized" | "notFound" | "unexpected" };

export async function getVideoProgress(videoId: string): Promise<VideoProgress | null> {
  if (!isUuid(videoId)) return null;
  const student = await getActiveStudent();
  if (!student) return null;

  const client = getServiceClient();
  const { data, error } = await client
    .from("video_progress")
    .select("video_id, last_position, watched_seconds, completed, completed_at, duration_seconds")
    .eq("student_id", student.id)
    .eq("video_id", videoId)
    .maybeSingle();
  throwIfError(error, "Failed to load video progress");
  if (!data) return null;

  const row = data as ProgressRow;
  return {
    videoId: row.video_id,
    lastPosition: Math.max(0, Number(row.last_position)),
    watchedSeconds: Math.max(0, Number(row.watched_seconds)),
    completed: row.completed === true,
    progressPercent: videoProgressPercent(row.duration_seconds ?? null, Math.max(0, Number(row.watched_seconds))),
    completedAt: toIso(row.completed_at),
  };
}

export type VideoProgressUpdateInput = {
  watchedSeconds: number;
  lastPosition: number;
  completed: boolean;
  durationSeconds?: number | null;
};

export async function updateVideoProgress(
  videoId: string,
  input: VideoProgressUpdateInput,
): Promise<VideoProgressResult> {
  const student = await getActiveStudent();
  if (!student) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(videoId)) {
    return { ok: false, error: "notFound" };
  }

  const client = getServiceClient();
  const { data: videoRow, error: videoError } = await client
    .from("videos")
    .select("id, duration_seconds")
    .eq("id", videoId)
    .maybeSingle();
  throwIfError(videoError, "Failed to load video");
  if (!videoRow) {
    return { ok: false, error: "notFound" };
  }

  const rawSeconds = Number(input?.watchedSeconds);
  const watchedSeconds = Number.isFinite(rawSeconds) && rawSeconds >= 0 ? Math.floor(rawSeconds) : 0;
  const lastPosition = Number.isFinite(Number(input?.lastPosition)) && Number(input.lastPosition) >= 0
    ? Math.floor(Number(input.lastPosition))
    : 0;
  const completed = input?.completed === true;
  const durationSeconds =
    input.durationSeconds !== undefined && input.durationSeconds !== null
      ? Math.max(0, Math.floor(Number(input.durationSeconds)))
      : (videoRow.duration_seconds ?? null);
  const now = new Date().toISOString();

  try {
    const { data: existing, error: existingError } = await client
      .from("video_progress")
      .select("watched_seconds, last_position, completed, completed_at")
      .eq("student_id", student.id)
      .eq("video_id", videoId)
      .maybeSingle();
    throwIfError(existingError, "Failed to load video progress");

    const existingRow = existing as {
      watched_seconds: number;
      last_position: number;
      completed: boolean;
      completed_at: string | null;
    } | null;
    const nextSeconds = Math.max(Number(existingRow?.watched_seconds ?? 0), watchedSeconds);
    const nextPosition = Math.max(Number(existingRow?.last_position ?? 0), lastPosition);
    const nextCompleted = existingRow?.completed === true || completed;

    const { error: upsertError } = await client
      .from("video_progress")
      .upsert(
        {
          student_id: student.id,
          video_id: videoId,
          last_position: nextPosition,
          watched_seconds: nextSeconds,
          completed: nextCompleted,
          completed_at: nextCompleted && !existingRow?.completed ? now : existingRow?.completed_at ?? null,
          duration_seconds: durationSeconds ?? undefined,
          updated_at: now,
        },
        { onConflict: "student_id,video_id" },
      );
    throwIfError(upsertError, "Failed to save video progress");

    return {
      ok: true,
      progress: {
        videoId,
        lastPosition: nextPosition,
        watchedSeconds: nextSeconds,
        completed: nextCompleted,
        progressPercent: videoProgressPercent(durationSeconds, nextSeconds),
        completedAt: nextCompleted ? now : null,
      },
    };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

/* -------------------------------------------------------------------------- */
/* Video list for a lesson (metadata only, no storage path)                   */
/* -------------------------------------------------------------------------- */

export async function getVideosForLesson(
  lessonId: string,
): Promise<{ videos: Video[]; lesson: VideoLesson } | null> {
  if (!isUuid(lessonId)) return null;

  const user = await getCurrentUser();
  const viewerRole: "guest" | "student" | "admin" = !user
    ? "guest"
    : user.role === "ADMIN"
      ? "admin"
      : "student";

  const client = getServiceClient();
  const { data: lessonRow, error: lessonError } = await client
    .from("lessons")
    .select("id, course_id, title, is_published")
    .eq("id", lessonId)
    .maybeSingle();
  throwIfError(lessonError, "Failed to load lesson");
  if (!lessonRow) return null;

  const lesson = lessonRow as { id: string; course_id: string; title: string; is_published: boolean };

  const { data: courseRow, error: courseError } = await client
    .from("courses")
    .select("is_published")
    .eq("id", lesson.course_id)
    .maybeSingle();
  throwIfError(courseError, "Failed to load course");
  if (!courseRow) return null;

  const isPublished = lesson.is_published === true && courseRow.is_published === true;
  if (!isPublished && viewerRole !== "admin") return null;

  const { data: videoRows, error: videoError } = await client
    .from("videos")
    .select("id, lesson_id, title, description, duration_seconds, position, is_active, passing_score, created_at, updated_at")
    .eq("lesson_id", lessonId)
    .eq("is_active", true)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  throwIfError(videoError, "Failed to load videos");

  return {
    videos: ((videoRows ?? []) as VideoRow[]).map(mapVideo),
    lesson: {
      id: lesson.id,
      courseId: lesson.course_id,
      courseTitle: "",
      slug: null,
      title: lesson.title,
      description: "",
      lessonOrder: 0,
      durationSeconds: null,
      isFree: false,
      isPublished: lesson.is_published === true,
      thumbnailUrl: null,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Correction video playback                                                  */
/* -------------------------------------------------------------------------- */

export type CorrectionVideoPlayback = {
  allowed: true;
  signedUrl: string;
  questionId: string;
} | { allowed: false; reason: "notFound" | "unpublished" | "videoMissing" | "locked" };

export async function getCorrectionVideoPlayback(
  questionId: string,
): Promise<CorrectionVideoPlayback> {
  if (!isUuid(questionId)) {
    return { allowed: false, reason: "notFound" };
  }

  const user = await getCurrentUser();
  const viewerRole: "guest" | "student" | "admin" = !user
    ? "guest"
    : user.role === "ADMIN"
      ? "admin"
      : "student";

  const client = getServiceClient();
  const { data: questionRow, error: questionError } = await client
    .from("questions")
    .select("id, video_id, correction_video_path, is_published")
    .eq("id", questionId)
    .maybeSingle();
  throwIfError(questionError, "Failed to load question");
  if (!questionRow) {
    return { allowed: false, reason: "notFound" };
  }

  const question = questionRow as { id: string; video_id: string | null; correction_video_path: string | null; is_published: boolean };
  if (!question.correction_video_path) {
    return { allowed: false, reason: "videoMissing" };
  }

  if (!question.video_id) {
    return { allowed: false, reason: "notFound" };
  }

  const { data: videoRow, error: videoError } = await client
    .from("videos")
    .select("id, lesson_id")
    .eq("id", question.video_id)
    .maybeSingle();
  throwIfError(videoError, "Failed to load video");
  if (!videoRow) {
    return { allowed: false, reason: "notFound" };
}

  const { data: lessonRow, error: lessonError } = await client
    .from("lessons")
    .select("id, course_id, is_published, is_free")
    .eq("id", videoRow.lesson_id)
    .maybeSingle();
  throwIfError(lessonError, "Failed to load lesson");
  if (!lessonRow) {
    return { allowed: false, reason: "notFound" };
}

  const lesson = lessonRow as { id: string; course_id: string; is_published: boolean; is_free: boolean };
  const { data: courseRow, error: courseError } = await client
    .from("courses")
    .select("is_published")
    .eq("id", lesson.course_id)
    .maybeSingle();
  throwIfError(courseError, "Failed to load course");
  if (!courseRow || lesson.is_published !== true || courseRow.is_published !== true) {
    return { allowed: false, reason: "unpublished" };
  }

  if (viewerRole === "admin") {
    const signed = await createSignedStorageUrl(question.correction_video_path);
    if (!signed.ok) {
      return { allowed: false, reason: "videoMissing" };
    }
    return { allowed: true, signedUrl: signed.signedUrl, questionId };
  }

  if (lesson.is_free === true || viewerRole === "student") {
    const signed = await createSignedStorageUrl(question.correction_video_path);
    if (!signed.ok) {
      return { allowed: false, reason: "videoMissing" };
    }
    return { allowed: true, signedUrl: signed.signedUrl, questionId };
  }

  return { allowed: false, reason: "locked" };
}

/* -------------------------------------------------------------------------- */
/* Per-video questions (student view: correct answers withheld)               */
/* -------------------------------------------------------------------------- */

export type StudentVideoQuestion = {
  id: string;
  questionText: string;
  explanation: string;
  correctionVideoUrl: string | null;
  position: number;
  answers: Array<{ id: string; text: string }>;
};

export async function getVideoQuestions(videoId: string): Promise<StudentVideoQuestion[] | null> {
  if (!isUuid(videoId)) return null;

  const client = getServiceClient();
  const { data: questionRows, error: questionError } = await client
    .from("questions")
    .select("id, prompt, explanation_darija, explanation_spanish, correction_video_path, position, is_published")
    .eq("video_id", videoId)
    .eq("is_published", true)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  throwIfError(questionError, "Failed to load questions");

  const questions = (questionRows ?? []) as Array<{
    id: string;
    prompt: string;
    explanation_darija: string;
    explanation_spanish: string;
    correction_video_path: string | null;
    position: number;
    is_published: boolean;
  }>;
  if (questions.length === 0) return [];

  const questionIds = questions.map((row) => row.id);
  const { data: optionRows, error: optionError } = await client
    .from("question_options")
    .select("id, question_id, text, sort_order")
    .in("question_id", questionIds)
    .order("sort_order", { ascending: true });
  throwIfError(optionError, "Failed to load answers");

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

  return questions.map((row) => ({
    id: row.id,
    questionText: row.prompt,
    explanation: row.explanation_darija || row.explanation_spanish || "",
    correctionVideoUrl: row.correction_video_path
      ? `/api/questions/${encodeURIComponent(row.id)}/correction-video/play`
      : null,
    position: Number(row.position),
    answers: optionsByQuestion.get(row.id) ?? [],
  }));
}

/* -------------------------------------------------------------------------- */
/* Quiz attempt submission (server-validated scoring)                         */
/* -------------------------------------------------------------------------- */

type GradedAnswer = {
  questionId: string;
  selectedOptionId: string;
  isCorrect: boolean;
};

export type VideoQuizSubmitInput = {
  answers: Record<string, string>; // questionId -> optionId
  attemptId?: string | null;
};

export type VideoQuizSubmitResult =
  | {
      ok: true;
      attemptId: string;
      score: number;
      totalQuestions: number;
      percent: number;
      passed: boolean;
      answers: Array<{
        questionId: string;
        questionText: string;
        selectedAnswerId: string;
        selectedAnswerText: string;
        correctAnswerId: string;
        correctAnswerText: string;
        isCorrect: boolean;
        explanation: string;
        correctionVideoUrl: string | null;
      }>;
    }
  | { ok: false, error: "unauthorized" | "notFound" | "incomplete" | "unexpected" };

export async function submitVideoQuiz(
  videoId: string,
  input: VideoQuizSubmitInput,
): Promise<VideoQuizSubmitResult> {
  const student = await getActiveStudent();
  if (!student) {
    return { ok: false, error: "unauthorized" };
  }

  if (!isUuid(videoId)) {
    return { ok: false, error: "notFound" };
  }

  const answers = input && input.answers && typeof input.answers === "object" && !Array.isArray(input.answers)
    ? input.answers
    : {};
  const answerEntries = Object.entries(answers);
  if (answerEntries.length === 0 || answerEntries.length > 500) {
    return { ok: false, error: "incomplete" };
  }

  const client = getServiceClient();
  const { data: videoRow, error: videoError } = await client
    .from("videos")
    .select("id, lesson_id, passing_score")
    .eq("id", videoId)
    .maybeSingle();
  throwIfError(videoError, "Failed to load video");
  if (!videoRow) {
    return { ok: false, error: "notFound" };
}

  const video = videoRow as { id: string; lesson_id: string; passing_score: number };

  const { data: lessonRow, error: lessonError } = await client
    .from("lessons")
    .select("id, course_id, is_published")
    .eq("id", video.lesson_id)
    .maybeSingle();
  throwIfError(lessonError, "Failed to load lesson");
  if (!lessonRow) {
    return { ok: false, error: "notFound" };
}

  const { data: courseRow, error: courseError } = await client
    .from("courses")
    .select("is_published")
    .eq("id", lessonRow.course_id)
    .maybeSingle();
  throwIfError(courseError, "Failed to load course");
  if (!courseRow || lessonRow.is_published !== true || courseRow.is_published !== true) {
    return { ok: false, error: "notFound" };
  }

  const { data: questionRows, error: questionError } = await client
    .from("questions")
    .select("id, prompt, explanation_darija, explanation_spanish, correction_video_path, position")
    .eq("video_id", videoId)
    .eq("is_published", true)
    .order("position", { ascending: true });
  throwIfError(questionError, "Failed to load questions");

  const questions = (questionRows ?? []) as Array<{
    id: string;
    prompt: string;
    explanation_darija: string;
    explanation_spanish: string;
    correction_video_path: string | null;
    position: number;
  }>;
  if (questions.length === 0) {
    return { ok: false, error: "notFound" };
  }

  const questionIds = questions.map((row) => row.id);
  const [{ data: optionRows, error: optionError }] = await Promise.all([
    client
      .from("question_options")
      .select("id, question_id, text, is_correct, sort_order")
      .in("question_id", questionIds)
      .order("sort_order", { ascending: true }),
  ]);
  throwIfError(optionError, "Failed to load answers");

  const optionsByQuestion = new Map<
    string,
    Array<{ id: string; text: string; isCorrect: boolean }>
  >();
  const correctOptionByQuestion = new Map<string, { id: string; text: string }>();
  for (const row of (optionRows ?? []) as Array<{
    id: string;
    question_id: string;
    text: string;
    is_correct: boolean;
    sort_order: number;
  }>) {
    const list = optionsByQuestion.get(row.question_id) ?? [];
    list.push({ id: row.id, text: row.text, isCorrect: row.is_correct === true });
    optionsByQuestion.set(row.question_id, list);
    if (row.is_correct === true && !correctOptionByQuestion.has(row.question_id)) {
      correctOptionByQuestion.set(row.question_id, { id: row.id, text: row.text });
    }
  }

  const graded: GradedAnswer[] = [];
  for (const question of questions) {
    const selected = answers[question.id];
    if (typeof selected !== "string") {
      return { ok: false, error: "incomplete" };
    }
    const options = optionsByQuestion.get(question.id);
    if (!options || !options.some((option) => option.id === selected)) {
      return { ok: false, error: "incomplete" };
    }
    const option = options.find((option) => option.id === selected)!;
    graded.push({ questionId: question.id, selectedOptionId: selected, isCorrect: option.isCorrect === true });
  }

  const score = graded.filter((item) => item.isCorrect).length;
  const totalQuestions = graded.length;
  const passingScore = Number(video.passing_score) || 70;
  const passed = totalQuestions > 0 ? score / totalQuestions >= passingScore / 100 : false;
  const percent = totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0;
  const now = new Date().toISOString();

  let attemptId = input.attemptId && isUuid(input.attemptId) ? input.attemptId : null;
  if (!attemptId) {
    attemptId = randomUUID();
  }

  try {
    const { error: attemptError } = await client
      .from("video_quiz_attempts")
      .upsert(
        {
          id: attemptId,
          student_id: student.id,
          video_id: videoId,
          score,
          total_questions: totalQuestions,
          passed,
          completed_at: now,
          updated_at: now,
        },
        { onConflict: "id" },
      );
    throwIfError(attemptError, "Failed to save quiz attempt");

    const existingAnswers = attemptId ? (
      await client
        .from("student_answers")
        .select("id")
        .eq("attempt_id", attemptId)
    ) : { data: null, error: null };
    throwIfError(existingAnswers.error, "Failed to load existing answers");
    const existingAnswerIds = ((existingAnswers.data ?? []) as Array<{ id: string }>).map(
      (row) => row.id,
    );
    if (existingAnswerIds.length > 0) {
      const { error: deleteError } = await client
        .from("student_answers")
        .delete()
        .in("id", existingAnswerIds);
      throwIfError(deleteError, "Failed to replace existing answers");
    }

    const { error: answersError } = await client
      .from("student_answers")
      .insert(
        graded.map((item) => ({
          id: randomUUID(),
          attempt_id: attemptId!,
          question_id: item.questionId,
          selected_answer_id: item.selectedOptionId,
          is_correct: item.isCorrect,
        })),
      );
    throwIfError(answersError, "Failed to save student answers");
  } catch {
    return { ok: false, error: "unexpected" };
  }

  const answerDetails = graded.map((item) => {
    const question = questions.find((row) => row.id === item.questionId);
    const selected = optionsByQuestion.get(item.questionId)?.find((option) => option.id === item.selectedOptionId);
    const correct = correctOptionByQuestion.get(item.questionId);
    return {
      questionId: item.questionId,
      questionText: question?.prompt ?? "",
      selectedAnswerId: item.selectedOptionId,
      selectedAnswerText: selected?.text ?? "",
      correctAnswerId: correct?.id ?? "",
      correctAnswerText: correct?.text ?? "",
      isCorrect: item.isCorrect === true,
      explanation: question ? (question.explanation_darija || question.explanation_spanish || "") : "",
      correctionVideoUrl: question?.correction_video_path
        ? `/api/questions/${encodeURIComponent(question.id)}/correction-video/play`
        : null,
    };
  });

  return {
    ok: true,
    attemptId: attemptId!,
    score,
    totalQuestions,
    percent,
    passed,
    answers: answerDetails,
  };
}

export type VideoQuizResult = {
  attemptId: string;
  score: number;
  totalQuestions: number;
  percent: number;
  passed: boolean;
  completedAt: string;
  answers: Array<{
    questionId: string;
    questionText: string;
    selectedAnswerId: string;
    selectedAnswerText: string;
    correctAnswerId: string;
    correctAnswerText: string;
    isCorrect: boolean;
    explanation: string;
    correctionVideoUrl: string | null;
  }>;
};

export async function getVideoQuizResult(
  videoId: string,
  attemptId: string,
): Promise<VideoQuizResult | null> {
  const student = await getActiveStudent();
  if (!student) return null;
  if (!isUuid(videoId) || !isUuid(attemptId)) return null;

  const client = getServiceClient();
  const { data: attemptRow, error: attemptError } = await client
    .from("video_quiz_attempts")
    .select("id, score, total_questions, passed, completed_at")
    .eq("id", attemptId)
    .eq("student_id", student.id)
    .eq("video_id", videoId)
    .maybeSingle();
  throwIfError(attemptError, "Failed to load quiz attempt");
  if (!attemptRow) return null;

  const attempt = attemptRow as { id: string; score: number; total_questions: number; passed: boolean; completed_at: string };

  const { data: answerRows, error: answerError } = await client
    .from("student_answers")
    .select("question_id, selected_answer_id, is_correct")
    .eq("attempt_id", attemptId);
  throwIfError(answerError, "Failed to load student answers");

  const answers = (answerRows ?? []) as Array<{
    question_id: string;
    selected_answer_id: string;
    is_correct: boolean;
  }>;

  const { data: questionRows, error: questionError } =
    answers.length > 0
      ? await client
          .from("questions")
          .select("id, prompt, explanation_darija, explanation_spanish, correction_video_path")
          .in("id", answers.map((row) => row.question_id))
      : { data: [], error: null };
  throwIfError(questionError, "Failed to load questions");
  const questions = (questionRows ?? []) as Array<{
    id: string;
    prompt: string;
    explanation_darija: string;
    explanation_spanish: string;
    correction_video_path: string | null;
  }>;
  const questionById = new Map(questions.map((row) => [row.id, row]));

  const selectedOptionIds = answers.map((row) => row.selected_answer_id);
  const [{ data: selectedRows, error: selectedError }, { data: correctRows, error: correctError }] =
    await Promise.all([
      selectedOptionIds.length > 0
        ? client.from("question_options").select("id, text").in("id", selectedOptionIds)
        : { data: [], error: null },
      client
        .from("question_options")
        .select("id, question_id, text")
        .eq("is_correct", true)
        .in("question_id", questions.map((row) => row.id)),
    ]);
  throwIfError(selectedError, "Failed to load selected answers");
  throwIfError(correctError, "Failed to load correct answers");

  const selectedById = new Map(
    ((selectedRows ?? []) as Array<{ id: string; text: string }>).map((row) => [row.id, row]),
  );
  const correctByQuestion = new Map<string, { id: string; text: string }>();
  for (const row of (correctRows ?? []) as Array<{ id: string; question_id: string; text: string }>) {
    if (!correctByQuestion.has(row.question_id)) {
      correctByQuestion.set(row.question_id, { id: row.id, text: row.text });
    }
  }

  return {
    attemptId: attempt.id,
    score: Number(attempt.score),
    totalQuestions: Number(attempt.total_questions),
    percent: attempt.total_questions > 0 ? Math.round((Number(attempt.score) / Number(attempt.total_questions)) * 100) : 0,
    passed: attempt.passed === true,
    completedAt: toIso(attempt.completed_at) ?? attempt.completed_at,
    answers: answers.map((answer) => {
      const question = questionById.get(answer.question_id);
      const selected = selectedById.get(answer.selected_answer_id);
      const correct = correctByQuestion.get(answer.question_id);
      return {
        questionId: answer.question_id,
        questionText: question?.prompt ?? "",
        selectedAnswerId: answer.selected_answer_id,
        selectedAnswerText: selected?.text ?? "",
        correctAnswerId: correct?.id ?? "",
        correctAnswerText: correct?.text ?? "",
        isCorrect: answer.is_correct === true,
        explanation: question ? (question.explanation_darija || question.explanation_spanish || "") : "",
        correctionVideoUrl: question?.correction_video_path
          ? `/api/questions/${encodeURIComponent(question.id)}/correction-video/play`
          : null,
      };
    }),
  };
}

/* -------------------------------------------------------------------------- */
/* Admin: video management                                                    */
/* -------------------------------------------------------------------------- */

export type AdminVideo = {
  id: string;
  lessonId: string;
  lessonTitle: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description: string;
  videoStoragePath: string | null;
  videoMimeType: string | null;
  durationSeconds: number | null;
  position: number;
  isActive: boolean;
  passingScore: number;
  createdAt: string;
  updatedAt: string;
};

export type VideoInput = {
  title: string;
  description: string;
  videoStoragePath: string | null;
  videoMimeType: string | null;
  durationSeconds: number | null;
  position: number;
  isActive: boolean;
  passingScore: number;
};

type AdminVideoRow = {
  id: string;
  lesson_id: string;
  title: string;
  description: string;
  video_storage_path: string | null;
  video_mime_type: string | null;
  duration_seconds: number | null;
  position: number;
  is_active: boolean;
  passing_score: number;
  created_at: string;
  updated_at: string;
  lessons?: {
    title: string;
    course_id: string;
    courses?: { title: string } | { title: string }[] | null;
  } | null;
};

function mapAdminVideo(row: AdminVideoRow): AdminVideo {
  const lessonRelation = Array.isArray(row.lessons) ? row.lessons[0] : row.lessons;
  const courseRelation = Array.isArray(lessonRelation?.courses)
    ? lessonRelation.courses[0]
    : lessonRelation?.courses;
  return {
    id: row.id,
    lessonId: row.lesson_id,
    lessonTitle: lessonRelation?.title ?? "",
    courseId: lessonRelation?.course_id ?? "",
    courseTitle: courseRelation?.title ?? "",
    title: row.title,
    description: row.description,
    videoStoragePath: row.video_storage_path,
    videoMimeType: row.video_mime_type,
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    position: Number(row.position),
    isActive: row.is_active === true,
    passingScore: Number(row.passing_score ?? 70),
    createdAt: toIsoRequired(row.created_at),
    updatedAt: toIsoRequired(row.updated_at),
  };
}

const VIDEO_SELECT = `id, lesson_id, title, description, video_storage_path, video_mime_type,
  duration_seconds, position, is_active, passing_score, created_at, updated_at,
  lessons(title, course_id, courses(title))`;

/**
 * All videos with their lesson/course context, ordered for admin display.
 */
export async function listAdminVideos(): Promise<AdminVideo[]> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const client = getServiceClient();
  const { data, error } = await client
    .from("videos")
    .select(VIDEO_SELECT)
    .order("lesson_id", { ascending: true })
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  throwIfError(error, "Failed to load videos");
  return ((data ?? []) as unknown as AdminVideoRow[]).map(mapAdminVideo);
}

/**
 * A single video with lesson/course context and its question count.
 */
export async function getVideoDetail(videoId: string): Promise<AdminVideo | null> {
  if (!isUuid(videoId)) return null;
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");
  const client = getServiceClient();
  const { data, error } = await client
    .from("videos")
    .select(VIDEO_SELECT)
    .eq("id", videoId)
    .maybeSingle();
  throwIfError(error, "Failed to load video");
  if (!data) return null;
  return mapAdminVideo(data as unknown as AdminVideoRow);
}

export type VideoMutationResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? Record<never, never> : T))
  | { ok: false, error: "unauthorized" | "notFound" | "validation" | "unexpected" };

export async function createVideo(
  lessonId: string,
  input: VideoInput,
): Promise<VideoMutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(lessonId)) return { ok: false, error: "notFound" };
  const title = typeof input?.title === "string" ? input.title.trim().slice(0, 160) : "";
  const description = typeof input?.description === "string" ? input.description.trim().slice(0, 2000) : "";
  if (title.length < 2) return { ok: false, error: "validation" };
  const position = Number.isFinite(Number(input?.position)) && Number(input.position) >= 0 ? Math.floor(Number(input.position)) : 0;
  const passingScore = Number.isFinite(Number(input?.passingScore)) && Number(input.passingScore) >= 0 && Number(input.passingScore) <= 100 ? Math.floor(Number(input.passingScore)) : 70;
  const durationSeconds =
    input.durationSeconds !== undefined && input.durationSeconds !== null && Number(input.durationSeconds) > 0
      ? Math.floor(Number(input.durationSeconds))
      : null;

  const client = getServiceClient();
  const { data: lessonRow, error: lessonError } = await client
    .from("lessons")
    .select("id, course_id")
    .eq("id", lessonId)
    .maybeSingle();
  throwIfError(lessonError, "Failed to load lesson");
  if (!lessonRow) return { ok: false, error: "notFound" };

  const id = randomUUID();
  const now = new Date().toISOString();
  try {
    const { error } = await client.from("videos").insert({
      id,
      lesson_id: lessonId,
      title,
      description,
      video_storage_path: input.videoStoragePath ?? null,
      video_mime_type: input.videoMimeType ?? null,
      duration_seconds: durationSeconds,
      position,
      is_active: input.isActive === true,
      passing_score: passingScore,
      created_at: now,
      updated_at: now,
    });
    throwIfError(error, "Failed to create video");
    await writeVideoAudit(admin.id, AUDIT_ACTIONS.videoCreated, "video", id);
    return { ok: true, id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateVideo(
  videoId: string,
  input: VideoInput,
): Promise<VideoMutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(videoId)) return { ok: false, error: "notFound" };
  const title = typeof input?.title === "string" ? input.title.trim().slice(0, 160) : "";
  if (title.length < 2) return { ok: false, error: "validation" };
  const position = Number.isFinite(Number(input?.position)) && Number(input.position) >= 0 ? Math.floor(Number(input.position)) : 0;
  const passingScore = Number.isFinite(Number(input?.passingScore)) && Number(input.passingScore) >= 0 && Number(input.passingScore) <= 100 ? Math.floor(Number(input.passingScore)) : 70;
  const durationSeconds =
    input.durationSeconds !== undefined && input.durationSeconds !== null && Number(input.durationSeconds) > 0
      ? Math.floor(Number(input.durationSeconds))
      : null;

  const client = getServiceClient();
  const { data: existing, error: existingError } = await client
    .from("videos")
    .select("id, video_storage_path")
    .eq("id", videoId)
    .maybeSingle();
  throwIfError(existingError, "Failed to load video");
  if (!existing) return { ok: false, error: "notFound" };
  const row = existing as { id: string; video_storage_path: string | null };

  const previousStoragePath = row.video_storage_path;
  const nextStoragePath =
    input.videoStoragePath === undefined ? previousStoragePath : (input.videoStoragePath ?? null);

  try {
    const { error } = await client
      .from("videos")
      .update({
        title,
        description: typeof input.description === "string" ? input.description.trim().slice(0, 2000) : "",
        video_storage_path: nextStoragePath,
        video_mime_type: input.videoMimeType === undefined ? null : (input.videoMimeType ?? null),
        duration_seconds: durationSeconds,
        position,
        is_active: input.isActive === true,
        passing_score: passingScore,
        updated_at: new Date().toISOString(),
      })
      .eq("id", videoId);
    throwIfError(error, "Failed to update video");
  } catch {
    return { ok: false, error: "unexpected" };
  }

  if (previousStoragePath && previousStoragePath !== nextStoragePath) {
    await deleteStorageObjects([previousStoragePath]).catch(() => undefined);
  }
  return { ok: true };
}

export async function deleteVideo(videoId: string): Promise<VideoMutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(videoId)) return { ok: false, error: "notFound" };
  const client = getServiceClient();
  const { data: existing, error: existingError } = await client
    .from("videos")
    .select("id, video_storage_path")
    .eq("id", videoId)
    .maybeSingle();
  throwIfError(existingError, "Failed to load video");
  if (!existing) return { ok: false, error: "notFound" };
  const row = existing as { id: string; video_storage_path: string | null };
  try {
    const { error } = await client.from("videos").delete().eq("id", videoId);
    throwIfError(error, "Failed to delete video");
    await writeVideoAudit(admin.id, AUDIT_ACTIONS.videoDeleted, "video", videoId);
  } catch {
    return { ok: false, error: "unexpected" };
  }
  if (row.video_storage_path) {
    await deleteStorageObjects([row.video_storage_path]).catch(() => undefined);
  }
  return { ok: true };
}

export type ReorderVideosResult = { ok: true } | { ok: false, error: "unauthorized" | "notFound" | "validation" | "unexpected" };

export async function reorderVideos(
  lessonId: string,
  orderedVideoIds: string[],
): Promise<ReorderVideosResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isUuid(lessonId)) return { ok: false, error: "notFound" };
  if (!Array.isArray(orderedVideoIds) || orderedVideoIds.some((id) => !isUuid(id))) {
    return { ok: false, error: "validation" };
  }
  const client = getServiceClient();
  const { data: lessonRow, error: lessonError } = await client
    .from("lessons")
    .select("id")
    .eq("id", lessonId)
    .maybeSingle();
  throwIfError(lessonError, "Failed to load lesson");
  if (!lessonRow) return { ok: false, error: "notFound" };

  const now = new Date().toISOString();
  try {
    const updates = orderedVideoIds.map((videoId, index) =>
      client
        .from("videos")
        .update({ position: index, updated_at: now })
        .eq("id", videoId)
        .eq("lesson_id", lessonId),
    );
    const results = await Promise.all(updates);
    const failed = results.find((result) => result.error);
    if (failed) throw failed.error;
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

async function writeVideoAudit(
  actorId: string,
  action: AuditAction,
  entityType: string,
  entityId: string,
): Promise<void> {
  try {
    await writeAuditLog(actorId, action, entityType, entityId);
  } catch {
    // Audit logging must never break the committed mutation.
  }
}
