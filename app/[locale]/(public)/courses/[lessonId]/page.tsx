import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, Eye, Lock, LogIn, PlayCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import {
  LessonPlaylistSidebar,
  type PlaylistItem,
  type PlaylistItemState,
} from "@/components/public/lesson-playlist-sidebar";
import { LessonWatchPlayer, type ViewerRole } from "@/components/public/lesson-watch-player";
import { VideoQuizSection } from "@/components/public/video-quiz-section";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getPathname, Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";
import {
  getLessonAuthorizationRecord,
  getLessonViewMetadata,
  getStudentLessonProgress,
} from "@/lib/data/academy";
import { formatDuration } from "@/lib/format";
import { getGoogleDriveEmbedUrl, isGoogleDriveStoragePath } from "@/lib/gdrive";
import { getServiceClient } from "@/lib/supabase/data";
import { cn } from "@/lib/utils";

export const instant = false;

type WatchPageParams = Promise<{ locale: Locale; lessonId: string }>;

export async function generateMetadata({ params }: { params: WatchPageParams }): Promise<Metadata> {
  const { lessonId } = await params;
  const [t, lesson] = await Promise.all([
    getTranslations("Public.watch"),
    getLessonViewMetadata(lessonId),
  ]);

  if (!lesson) {
    return { title: t("metaTitle"), robots: { index: false, follow: false } };
  }

  return {
    title: lesson.title,
    description: lesson.description || `${lesson.courseTitle} · Rokhsati Fácil Academy`,
    robots: lesson.isAdminPreview ? { index: false, follow: false } : undefined,
  };
}

async function getCoursePlaylist(
  courseId: string,
  currentLessonId: string,
  viewer: ViewerRole,
  studentId: string | null,
): Promise<{
  items: PlaylistItem[];
  completedCount: number;
  nextLesson: PlaylistItem | null;
}> {
  const client = getServiceClient();
  const { data: lessonRows } = await client
    .from("lessons")
    .select("id, title, lesson_order, duration_seconds, is_free, thumbnail_path")
    .eq("course_id", courseId)
    .eq("is_published", true)
    .order("lesson_order", { ascending: true })
    .order("created_at", { ascending: true });

  const lessons = (lessonRows ?? []) as Array<{
    id: string;
    title: string;
    lesson_order: number;
    duration_seconds: number | null;
    is_free: boolean;
    thumbnail_path: string | null;
  }>;

  const completedIds = new Set<string>();
  if (viewer === "student" && studentId && lessons.length > 0) {
    const { data: progressRows } = await client
      .from("lesson_progress")
      .select("lesson_id, completed")
      .eq("student_id", studentId)
      .in("lesson_id", lessons.map((l) => l.id));

    for (const row of (progressRows ?? []) as Array<{ lesson_id: string; completed: boolean }>) {
      if (row.completed === true) {
        completedIds.add(row.lesson_id);
      }
    }
  }

  let completedCount = 0;
  const items: PlaylistItem[] = lessons.map((row, index) => {
    const isCompleted = completedIds.has(row.id);
    if (isCompleted) completedCount += 1;

    const isCurrent = row.id === currentLessonId;
    const prevCompleted = index === 0 ? true : completedIds.has(lessons[index - 1].id);
    const isUnlocked =
      viewer === "admin" ||
      row.is_free === true ||
      (viewer === "student" && (index === 0 || prevCompleted || isCompleted));

    let state: PlaylistItemState = "LOCKED";
    if (isCurrent) state = "CURRENT";
    else if (isCompleted) state = "COMPLETED";
    else if (isUnlocked) state = "UNLOCKED";

    return {
      id: row.id,
      orderNumber: index + 1,
      title: row.title,
      durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
      thumbnailUrl: row.thumbnail_path ? `/api/lessons/${encodeURIComponent(row.id)}/thumbnail` : null,
      state,
      isFree: row.is_free === true,
    };
  });

  const currentIndex = items.findIndex((item) => item.id === currentLessonId);
  const nextLesson = currentIndex >= 0 && currentIndex < items.length - 1 ? items[currentIndex + 1] : null;

  return { items, completedCount, nextLesson };
}

async function getPrimaryVideoForLesson(lessonId: string): Promise<{ id: string; title: string } | null> {
  try {
    const client = getServiceClient();
    const { data, error } = await client
      .from("videos")
      .select("id, title")
      .eq("lesson_id", lessonId)
      .eq("is_active", true)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return { id: String(data.id), title: String(data.title) };
  } catch {
    return null;
  }
}

export default async function LessonWatchPage({ params }: { params: WatchPageParams }) {
  const { locale, lessonId } = await params;
  const [t, lesson, user] = await Promise.all([
    getTranslations("Public.watch"),
    getLessonViewMetadata(lessonId),
    getCurrentUser(),
  ]);

  if (!lesson) {
    notFound();
  }

  const viewer: ViewerRole = !user ? "guest" : user.role === "ADMIN" ? "admin" : "student";
  const canPlay = viewer === "admin" || viewer === "student" || lesson.isFree;

  const [progress, authRecord, playlist, primaryVideo] = await Promise.all([
    viewer === "student" ? getStudentLessonProgress(lesson.id) : Promise.resolve(null),
    canPlay ? getLessonAuthorizationRecord(lesson.id) : Promise.resolve(null),
    getCoursePlaylist(lesson.courseId, lesson.id, viewer, user?.id ?? null),
    canPlay ? getPrimaryVideoForLesson(lesson.id) : Promise.resolve(null),
  ]);

  const googleDriveEmbedUrl =
    authRecord?.videoStoragePath && isGoogleDriveStoragePath(authRecord.videoStoragePath)
      ? getGoogleDriveEmbedUrl(authRecord.videoStoragePath)
      : null;

  const backHref =
    viewer === "student" ? "/dashboard" : viewer === "admin" ? "/admin/lessons" : "/courses";
  const backLabel = viewer === "student" ? t("backToDashboard") : t("backToCourses");

  const loginHref = `/login?next=${encodeURIComponent(`/${locale}/courses/${lesson.id}`)}`;
  const nextLesson = playlist.nextLesson;
  const nextDuration = nextLesson ? formatDuration(nextLesson.durationSeconds) : "";

  return (
    <div className="w-full max-w-full overflow-x-hidden bg-background py-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 sm:px-6">
        {/* Back navigation */}
        <div>
          <Link
            href={backHref}
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "-ms-2 text-muted-foreground hover:text-foreground",
            )}
          >
            <ArrowLeft className="flip-in-rtl size-4" aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
        </div>

        {lesson.isAdminPreview ? (
          <div
            role="note"
            className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-small text-warning"
          >
            <Eye className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t("draftPreview")}</span>
          </div>
        ) : null}

        {/* YouTube-style 2-column grid (70% / 30% on desktop, stacked on mobile) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)] lg:items-start">
          {/* LEFT COLUMN — Video Player, Details, QCM, Next Video Preview */}
          <div className="flex min-w-0 flex-col gap-5">
            <header className="flex min-w-0 flex-col gap-1">
              <p className="text-overline font-semibold uppercase tracking-wide text-primary">
                {t("eyebrow", { number: lesson.lessonOrder + 1 })}
              </p>
              <h1 className="break-words text-xl font-semibold leading-snug tracking-tight text-foreground sm:text-h1">
                {lesson.title}
              </h1>
            </header>

            {canPlay ? (
              <LessonWatchPlayer
                key={lesson.id}
                lessonId={lesson.id}
                title={lesson.title}
                posterUrl={lesson.thumbnailUrl}
                viewer={viewer}
                initialProgress={progress}
                durationSeconds={lesson.durationSeconds}
                googleDriveEmbedUrl={googleDriveEmbedUrl}
              />
            ) : (
              <Card className="flex flex-col items-center gap-4 rounded-2xl border border-border/70 p-8 text-center sm:p-14">
                <span
                  aria-hidden="true"
                  className="flex size-14 items-center justify-center rounded-full bg-secondary text-primary"
                >
                  <Lock className="size-6" />
                </span>
                <h2 className="text-h2 font-semibold text-foreground">{t("lockedTitle")}</h2>
                <p className="max-w-md text-body text-muted-foreground" role="alert">
                  {t("lockedMessage")}
                </p>
                <Link href={loginHref} className={buttonVariants({ size: "lg" })}>
                  <LogIn className="flip-in-rtl size-4" aria-hidden="true" />
                  <span>{t("loginCta")}</span>
                </Link>
              </Card>
            )}

            {lesson.description ? (
              <section className="rounded-2xl border border-border/60 bg-surface p-5 sm:p-6">
                <p className="whitespace-pre-line text-body leading-relaxed text-muted-foreground">
                  {lesson.description}
                </p>
              </section>
            ) : null}

            {/* Mandatory / interactive QCM section */}
            {canPlay ? (
              <VideoQuizSection
                locale={locale}
                videoId={primaryVideo?.id ?? null}
                lessonId={lesson.id}
                videoTitle={primaryVideo?.title ?? lesson.title}
                canSubmit={canPlay}
                nextLessonHref={nextLesson ? `/courses/${encodeURIComponent(nextLesson.id)}` : null}
              />
            ) : null}

            {/* Next video preview card */}
            {nextLesson ? (
              <section
                aria-label="Vidéo suivante"
                className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-surface p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5"
              >
                <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl border border-border/60 bg-secondary sm:w-44">
                  {nextLesson.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={nextLesson.thumbnailUrl}
                      alt={nextLesson.title}
                      className={cn(
                        "size-full object-cover",
                        nextLesson.state === "LOCKED" && "opacity-60 grayscale-[35%]",
                      )}
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center bg-secondary text-muted-foreground">
                      <PlayCircle className="size-8 opacity-60" aria-hidden="true" />
                    </div>
                  )}
                  {nextLesson.state === "LOCKED" ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                      <Lock className="size-5 text-white" aria-hidden="true" />
                    </div>
                  ) : null}
                  {nextDuration ? (
                    <span className="absolute end-1.5 bottom-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white">
                      {nextDuration}
                    </span>
                  ) : null}
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <p className="text-caption font-semibold uppercase tracking-wide text-muted-foreground">
                    Vidéo suivante
                  </p>
                  <h2 className="line-clamp-2 text-body font-semibold text-foreground">
                    {nextLesson.title}
                  </h2>
                  <p className="text-caption text-muted-foreground">
                    {nextLesson.state === "LOCKED"
                      ? "Terminez le test pour débloquer la vidéo suivante."
                      : "Vidéo suivante débloquée"}
                  </p>
                </div>

                {nextLesson.state === "LOCKED" ? (
                  <span className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-secondary px-4 py-2.5 text-small font-medium text-muted-foreground">
                    <Lock className="size-4" aria-hidden="true" />
                    <span>Verrouillée</span>
                  </span>
                ) : (
                  <a
                    href={getPathname({
                      href: `/courses/${encodeURIComponent(nextLesson.id)}`,
                      locale,
                    })}
                    className={cn(buttonVariants({ size: "default" }), "shrink-0")}
                  >
                    <span>Regarder</span>
                    <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
                  </a>
                )}
              </section>
            ) : null}
          </div>

          {/* RIGHT COLUMN — Course Playlist Sidebar */}
          <div className="min-w-0 lg:sticky lg:top-20">
            <LessonPlaylistSidebar
              courseTitle={lesson.courseTitle}
              items={playlist.items}
              completedCount={playlist.completedCount}
              totalCount={playlist.items.length}
              currentLessonId={lesson.id}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
