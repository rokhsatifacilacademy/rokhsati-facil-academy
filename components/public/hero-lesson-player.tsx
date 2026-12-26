import { BookOpen, PlayCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { CatalogLesson } from "@/lib/data/academy";
import { durationInMinutes, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

type HeroLessonPlayerProps = {
  freeLesson: CatalogLesson | null;
  watchHref: string | null;
};

function HeroLessonPlayer({ freeLesson, watchHref }: HeroLessonPlayerProps) {
  const t = useTranslations("Public.hero");
  const coursesT = useTranslations("Public.courses");

  const minutes = freeLesson ? durationInMinutes(freeLesson.durationSeconds) : null;
  const videoRef = useRef<HTMLVideoElement>(null);

  // Pause video and release the media source when the component unmounts so
  // audio does not keep playing when navigating away from this screen.
  useEffect(() => {
    return () => {
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    };
  }, []);

  return (
    <>
      <p className="text-start text-overline font-semibold text-primary uppercase">
        {t("freeLessonEyebrow")}
      </p>
      <h2 id="hero-panel-title" className="mt-1.5 text-start text-h3 font-semibold text-foreground">
        {freeLesson ? freeLesson.title : t("freeLessonEmptyTitle")}
      </h2>

      {freeLesson ? (
        <>
          <div className="mt-5 aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
            <video
              key={freeLesson.id}
              ref={videoRef}
              controls
              playsInline
              preload="metadata"
              poster={freeLesson.thumbnailUrl ?? undefined}
              src={`/api/lessons/${encodeURIComponent(freeLesson.id)}/play`}
              aria-label={t("freeLessonVideoLabel", { title: freeLesson.title })}
              className="size-full object-contain"
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-caption text-muted-foreground">{freeLesson.courseTitle}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
                <span>
                  {minutes
                    ? coursesT("durationMinutes", { minutes })
                    : formatDuration(freeLesson.durationSeconds)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-success">{coursesT("freeLabel")}</span>
              </p>
            </div>
            {watchHref ? (
              <Link
                href={watchHref}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                <PlayCircle className="size-4" aria-hidden="true" />
                <span>{t("freeLessonWatchCta")}</span>
              </Link>
            ) : null}
          </div>
        </>
      ) : (
        <div className="mt-5 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-surface px-5 py-10 text-center">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <BookOpen className="size-5" />
          </span>
          <p className="max-w-sm text-small text-muted-foreground">{t("freeLessonEmptyBody")}</p>
          <Link href="/courses" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            {coursesT("metaTitle")}
          </Link>
        </div>
      )}
    </>
  );
}

export { HeroLessonPlayer };
