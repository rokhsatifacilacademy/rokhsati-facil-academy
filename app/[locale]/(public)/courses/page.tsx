import type { Metadata } from "next";
import Image from "next/image";
import { BookOpen, Clock3, Lock, PlayCircle, Unlock } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getPathname, Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getPublishedCatalog, type CatalogCourse, type CatalogLesson } from "@/lib/data/academy";
import { buildLoginPath } from "@/lib/auth/redirects";
import { getCurrentUser } from "@/lib/auth/session";
import { durationInMinutes, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Public.courses");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  };
}

/* Course card data shape returned by the public catalog.
   thumbnailUrl / hasThumbnail / permitType are populated by the backend once the
   courses table carries permit_type and the catalog projection includes the course
   thumbnail. Until then they read as undefined and the UI gracefully falls back. */
type PublicCourseCard = CatalogCourse & {
  thumbnailUrl?: string | null;
  hasThumbnail?: boolean;
  permitType?: string;
};

export default async function CoursesPage() {
  const [t, navT, locale] = await Promise.all([
    getTranslations("Public.courses"),
    getTranslations("Public.nav"),
    getLocale(),
  ]);
  const catalog = await getPublishedCatalog();
  const user = await getCurrentUser();
  const viewer: "guest" | "student" | "admin" = !user
    ? "guest"
    : user.role === "ADMIN"
      ? "admin"
      : "student";

  return (
    <div className="bg-background py-12 sm:py-16">
      <div className="container-page flex flex-col gap-10">
        <header className="mx-auto max-w-3xl text-center flex flex-col items-center">
          <p className="text-overline font-semibold text-primary uppercase text-center">{t("eyebrow")}</p>
          <h1 className="mt-2 text-h1 font-semibold text-foreground text-center">{t("title")}</h1>
          <p className="mt-4 text-body-lg text-muted-foreground text-center mx-auto max-w-2xl">{t("description")}</p>
        </header>

        {catalog.courses.length === 0 ? (
          <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-12">
            <span
              aria-hidden="true"
              className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
            >
              <BookOpen className="size-5" />
            </span>
            <h2 className="text-h2 font-semibold text-foreground">{t("emptyTitle")}</h2>
            <p className="max-w-md text-small text-muted-foreground">{t("emptyBody")}</p>
          </Card>
        ) : (
          <>
            <div className="flex flex-col gap-12">
              {catalog.courses.map((course) => {
                const card = course as PublicCourseCard;
                return (
                  <section key={course.id} aria-labelledby={`course-${course.id}`}>
                    <div className="flex flex-col items-center text-center gap-3 border-b border-border pb-5">
                      {card.hasThumbnail && card.thumbnailUrl ? (
                        <div className="relative w-full max-w-md mx-auto rounded-2xl overflow-hidden shadow-md ring-1 ring-slate-900/5">
                          <Image
                            src={card.thumbnailUrl}
                            alt={card.title}
                            fill
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 300px"
                            className="object-cover"
                            priority
                            unoptimized
                          />
                        </div>
                      ) : null}
                      <div className="max-w-3xl mx-auto text-center flex flex-col items-center">
                        {card.permitType ? (
                          <Badge variant="secondary" className="text-brand-navy-deep font-bold">
                            {card.permitType}
                          </Badge>
                        ) : null}
                        <h2
                          id={`course-${course.id}`}
                          className="text-h2 font-semibold text-foreground text-center"
                        >
                          {course.title}
                        </h2>
                        {course.description ? (
                          <p className="mt-2 text-body text-muted-foreground text-center max-w-2xl mx-auto">{course.description}</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                        <Badge variant="secondary">
                          {t("lessonsCount", { count: course.totalLessons })}
                        </Badge>
                        <Badge variant="success">
                          {t("freeLessonsCount", { count: course.availableLessons })}
                        </Badge>
                        <Badge variant="outline">
                          {t("lockedLessonsCount", { count: course.lockedLessons })}
                        </Badge>
                      </div>
                    </div>

                    {course.lessons.length === 0 ? (
                      <p className="mt-5 text-small text-muted-foreground">{t("emptyLessons")}</p>
                    ) : (
                      <ul className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                        {course.lessons.map((lesson, index) => (
                          <CourseLessonCard
                            key={lesson.id}
                            lesson={lesson}
                            position={index + 1}
                            viewer={viewer}
                            locale={locale}
                          />
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
            <Link href={buildLoginPath(locale, `/${locale}/courses`)}>{navT("login")}</Link>
          </>
        )}
      </div>
    </div>
  );
}

async function CourseLessonCard({
  lesson,
  position,
  viewer,
  locale,
}: {
  lesson: CatalogLesson;
  position: number;
  viewer: "guest" | "student" | "admin";
  locale: Locale;
}) {
  const t = await getTranslations("Public.courses");
  const minutes = durationInMinutes(lesson.durationSeconds);
  const durationLabel = minutes
    ? t("durationMinutes", { minutes })
    : formatDuration(lesson.durationSeconds);

  // Signed-in students and admins can play every published lesson, so the
  // badge always shows "unlocked". Guests see the free/locked badge based on
  // `lesson.isFree`.
  const isUnlocked = viewer !== "guest" || lesson.isFree;

  return (
    <li>
      <Card className="flex h-full flex-col overflow-hidden p-0">
        <div className="relative aspect-video w-full overflow-hidden bg-primary">
          {lesson.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={lesson.thumbnailUrl}
              alt=""
              loading="lazy"
              className="size-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex size-full items-center justify-center bg-secondary text-primary"
            >
              <PlayCircle className="size-10" />
            </div>
          )}
          <span className="absolute start-3 top-3">
            <Badge variant={isUnlocked ? "success" : "secondary"}>
              {isUnlocked ? (
                <Unlock className="size-3.5" aria-hidden="true" />
              ) : (
                <Lock className="size-3.5" aria-hidden="true" />
              )}
              {isUnlocked ? t("freeLabel") : t("lockedLabel")}
            </Badge>
          </span>
        </div>

        <div className="flex flex-1 flex-col p-5">
          <p className="text-caption text-muted-foreground">
            {t("lessonNumber", { number: (lesson.lessonOrder ?? position) + 1 })}
            {durationLabel ? (
              <>
                {" · "}
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="size-3.5" aria-hidden="true" />
                  {durationLabel}
                </span>
              </>
            ) : null}
          </p>
          <h3 className="mt-1.5 text-h3 font-semibold text-foreground">{lesson.title}</h3>
          {lesson.description ? (
            <p className="mt-2 flex-1 text-small text-muted-foreground">{lesson.description}</p>
          ) : (
            <div className="flex-1" />
          )}
          <div className="mt-5">
            <a
              href={getPathname({
                href: `/courses/${encodeURIComponent(lesson.id)}`,
                locale,
              })}
              className={cn(buttonVariants({ variant: lesson.isFree ? "default" : "outline" }))}
            >
              {lesson.isFree ? (
                <PlayCircle className="size-4" aria-hidden="true" />
              ) : (
                <Lock className="size-4" aria-hidden="true" />
              )}
              <span>{t("watchCta")}</span>
            </a>
          </div>
        </div>
      </Card>
    </li>
  );
}
