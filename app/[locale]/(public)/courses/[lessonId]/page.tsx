import type { Metadata } from "next";
import { ArrowLeft, Clock3, Eye, Lock, LogIn, PlayCircle, Unlock } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { LessonWatchPlayer, type ViewerRole } from "@/components/public/lesson-watch-player";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import {
  getLessonAuthorizationRecord,
  getLessonViewMetadata,
  getStudentLessonProgress,
} from "@/lib/data/academy";
import { getGoogleDriveEmbedUrl, isGoogleDriveStoragePath } from "@/lib/gdrive";
import { durationInMinutes, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

type WatchPageParams = Promise<{ locale: string; lessonId: string }>;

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

export default async function LessonWatchPage({ params }: { params: WatchPageParams }) {
  const { locale, lessonId } = await params;
  const [t, coursesT, lesson, user] = await Promise.all([
    getTranslations("Public.watch"),
    getTranslations("Public.courses"),
    getLessonViewMetadata(lessonId),
    getCurrentUser(),
  ]);

  if (!lesson) {
    notFound();
  }

  const viewer: ViewerRole = !user ? "guest" : user.role === "ADMIN" ? "admin" : "student";

  const canPlay = viewer === "admin" || viewer === "student" || lesson.isFree;
  const isUnlocked = viewer !== "guest" || lesson.isFree;
  const [progress, authRecord] = await Promise.all([
    viewer === "student" ? getStudentLessonProgress(lesson.id) : Promise.resolve(null),
    canPlay ? getLessonAuthorizationRecord(lesson.id) : Promise.resolve(null),
  ]);
  const googleDriveEmbedUrl =
    authRecord?.videoStoragePath && isGoogleDriveStoragePath(authRecord.videoStoragePath)
      ? getGoogleDriveEmbedUrl(authRecord.videoStoragePath)
      : null;

  const backHref =
    viewer === "student" ? "/dashboard" : viewer === "admin" ? "/admin/lessons" : "/courses";
  const backLabel =
    viewer === "student"
      ? t("backToDashboard")
      : viewer === "admin"
        ? t("backToCourses")
        : t("backToCourses");

  const minutes = durationInMinutes(lesson.durationSeconds);
  const durationLabel = minutes
    ? coursesT("durationMinutes", { minutes })
    : formatDuration(lesson.durationSeconds);

  const loginHref = `/login?next=${encodeURIComponent(`/${locale}/courses/${lesson.id}`)}`;

  return (
    <div className="bg-background py-10 sm:py-14 overflow-x-hidden w-full max-w-full box-border">
      <div className="w-full max-w-3xl lg:max-w-6xl mx-auto px-4 sm:px-6 min-w-0 flex flex-col gap-6">
        <div>
          <Link
            href={backHref}
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2")}
          >
            <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
        </div>

        {lesson.isAdminPreview ? (
          <div
            role="note"
            className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft p-3 text-small text-warning"
          >
            <Eye className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t("draftPreview")}</span>
          </div>
        ) : null}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,0.85fr)] lg:items-start min-w-0 w-full">
          <div className="flex flex-col gap-5 min-w-0 w-full">
            {canPlay ? (
              <LessonWatchPlayer
                lessonId={lesson.id}
                title={lesson.title}
                posterUrl={lesson.thumbnailUrl}
                viewer={viewer}
                initialProgress={progress}
                durationSeconds={lesson.durationSeconds}
                googleDriveEmbedUrl={googleDriveEmbedUrl}
              />
            ) : (
              <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-12">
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
                <p className="max-w-md text-caption text-muted-foreground">{t("loginNote")}</p>
                <Link href={loginHref} className={buttonVariants({})}>
                  <LogIn className="flip-in-rtl size-4" aria-hidden="true" />
                  <span>{t("loginCta")}</span>
                </Link>
              </Card>
            )}
          </div>

          <aside className="flex flex-col gap-5 min-w-0 w-full">
            <Card className="w-full max-w-full overflow-hidden p-4 sm:p-6">
              <p className="text-overline font-semibold text-primary uppercase">
                {t("eyebrow", { number: lesson.lessonOrder + 1 })}
              </p>
              <h1 className="mt-2 text-h2 font-semibold text-foreground">{lesson.title}</h1>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Badge variant={isUnlocked ? "success" : "secondary"}>
                  {isUnlocked ? (
                    <Unlock className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Lock className="size-3.5" aria-hidden="true" />
                  )}
                  {isUnlocked ? t("freeLabel") : t("lockedLabel")}
                </Badge>
                {durationLabel ? (
                  <Badge variant="outline">
                    <Clock3 className="size-3.5" aria-hidden="true" />
                    {durationLabel}
                  </Badge>
                ) : null}
              </div>

              <dl className="mt-5 divide-y divide-border border-t border-border text-small">
                <div className="flex flex-col gap-1 py-3">
                  <dt className="text-caption text-muted-foreground">{t("courseLabel")}</dt>
                  <dd className="font-semibold text-foreground">{lesson.courseTitle}</dd>
                </div>
                <div className="flex flex-col gap-1 py-3">
                  <dt className="text-caption text-muted-foreground">{t("durationLabel")}</dt>
                  <dd className="font-semibold text-foreground">{durationLabel || "—"}</dd>
                </div>
                <div className="flex flex-col gap-1 py-3">
                  <dt className="text-caption text-muted-foreground">{t("accessLabel")}</dt>
                  <dd className="font-semibold text-foreground">
                    {lesson.isFree ? t("freeLabel") : t("lockedLabel")}
                  </dd>
                </div>
              </dl>

              {lesson.description ? (
                <p className="mt-4 border-t border-border pt-4 text-small text-muted-foreground">
                  {lesson.description}
                </p>
              ) : null}

              {viewer === "guest" && lesson.isFree ? (
                <p className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-background p-3 text-caption text-muted-foreground">
                  <PlayCircle className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>{coursesT("guestHint")}</span>
                </p>
              ) : null}
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}
