import type { Metadata } from "next";
import { ArrowLeft, Eye, Film, ImageIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { AdminLessonForm } from "@/components/admin/admin-lesson-form";
import { AdminMediaUploader } from "@/components/admin/admin-media-uploader";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getAdminLesson, listAdminCourses, listAdminUnits } from "@/lib/data/academy";
import { getLessonVideoMaxBytes, LESSON_THUMBNAIL_MAX_BYTES } from "@/lib/supabase/storage";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.lessons");

  return {
    title: t("metaEditTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminEditLessonPage({
  params,
}: {
  params: Promise<{ locale: string; lessonId: string }>;
}) {
  const { lessonId } = await params;
  const [t, lesson, courses, units] = await Promise.all([
    getTranslations("Admin.lessons"),
    getAdminLesson(lessonId),
    listAdminCourses(),
    listAdminUnits(),
  ]);

  if (!lesson) {
    notFound();
  }

  const maxVideoBytes = getLessonVideoMaxBytes();
  const thumbnailPreviewUrl = lesson.hasThumbnail
    ? `/api/lessons/${encodeURIComponent(lesson.id)}/thumbnail?t=${encodeURIComponent(lesson.updatedAt)}`
    : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/admin/courses"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2")}
        >
          <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
          <span>{t("form.backToCourses")}</span>
        </Link>
        <Link
          href={`/courses/${lesson.id}`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Eye className="size-4" aria-hidden="true" />
          <span>{t("form.previewLesson")}</span>
        </Link>
      </div>

      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{lesson.title}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("form.editDescription")}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge variant={lesson.isPublished ? "default" : "outline"}>
            {lesson.isPublished ? t("publication.published") : t("publication.draft")}
          </Badge>
          <Badge variant={lesson.isFree ? "success" : "secondary"}>
            {lesson.isFree ? t("access.free") : t("access.locked")}
          </Badge>
          <Badge variant={lesson.hasVideo ? "success" : "warning"}>
            {lesson.hasVideo ? t("videoReady") : t("videoMissing")}
          </Badge>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] xl:items-start">
        <AdminLessonForm
          mode="edit"
          lessonId={lesson.id}
          courses={courses.map((course) => ({ id: course.id, title: course.title }))}
          units={units.map((unit) => ({ id: unit.id, courseId: unit.courseId, title: unit.title }))}
          initial={{
            title: lesson.title,
            description: lesson.description,
            courseId: lesson.courseId,
            unitId: lesson.unitId,
            lessonOrder: lesson.lessonOrder,
            durationSeconds: lesson.durationSeconds,
            isFree: lesson.isFree,
            isPublished: lesson.isPublished,
            hasVideo: lesson.hasVideo,
            sections: lesson.sections,
          }}
        />

        <div className="flex flex-col gap-6">
          <Card id="video" className="scroll-mt-24 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
              >
                <Film className="size-5" />
              </span>
              <div>
                <h2 className="text-h3 font-semibold text-foreground">
                  {t("form.videoSectionTitle")}
                </h2>
                <p className="mt-0.5 text-caption text-muted-foreground">
                  {t("form.videoSectionDescription")}
                </p>
              </div>
            </div>
            <div className="mt-5">
              <AdminMediaUploader
                kind="video"
                lessonId={lesson.id}
                hasCurrent={lesson.hasVideo}
                currentName={lesson.videoOriginalName}
                currentSizeBytes={lesson.videoSizeBytes}
                maxBytes={maxVideoBytes}
              />
            </div>
          </Card>

          <Card id="thumbnail" className="scroll-mt-24 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
              >
                <ImageIcon className="size-5" />
              </span>
              <div>
                <h2 className="text-h3 font-semibold text-foreground">
                  {t("form.thumbnailSectionTitle")}
                </h2>
                <p className="mt-0.5 text-caption text-muted-foreground">
                  {t("form.thumbnailSectionDescription")}
                </p>
              </div>
            </div>
            <div className="mt-5">
              <AdminMediaUploader
                kind="thumbnail"
                lessonId={lesson.id}
                hasCurrent={lesson.hasThumbnail}
                currentPreviewUrl={thumbnailPreviewUrl}
                maxBytes={LESSON_THUMBNAIL_MAX_BYTES}
              />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
