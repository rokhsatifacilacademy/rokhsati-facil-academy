import type { Metadata } from "next";
import { ArrowRight, BookOpen, CheckCircle2 } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { startLessonAndOpenAction } from "@/app/actions/learning";
import { SubmitButton } from "@/components/shared/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import { getStudentLessonLibrary } from "@/lib/data/learning";
import { formatDate } from "@/lib/format";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Student.meta");

  return {
    title: t("lessons"),
    robots: { index: false, follow: false },
  };
}

export default async function StudentLessonsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("Student.lessons");
  const library = await getStudentLessonLibrary(locale);

  const statusLabel = {
    NOT_STARTED: t("notStarted"),
    IN_PROGRESS: t("inProgress"),
    COMPLETED: t("completed"),
  } as const;

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <BookOpen className="size-5" />
            </span>
            <div>
              <p className="text-small font-semibold text-foreground">{t("courseProgressLabel")}</p>
              <p className="mt-1 text-small text-muted-foreground">
                {t("moduleProgress", {
                  completed: library.completedLessons,
                  total: library.totalLessons,
                })}
              </p>
            </div>
          </div>
          <div className="w-full md:max-w-sm">
            <div className="flex items-center justify-between text-caption font-semibold text-muted-foreground">
              <span>{t("courseProgressLabel")}</span>
              <span>{library.overallPercent}%</span>
            </div>
            <Progress
              value={library.overallPercent}
              aria-label={t("courseProgressLabel")}
              className="mt-2"
            />
          </div>
        </div>
      </Card>

      {library.modules.length === 0 ? (
        <Card className="p-6 text-small text-muted-foreground">{t("empty")}</Card>
      ) : (
        <div className="flex flex-col gap-6">
          {library.modules.map((module, moduleIndex) => (
            <section key={module.id} aria-labelledby={`module-${module.id}`}>
              <Card className="overflow-hidden">
                <div className="border-b border-border bg-surface p-5 sm:p-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="max-w-2xl">
                      <p className="text-caption font-semibold text-primary uppercase">
                        {t("moduleLabel", { number: moduleIndex + 1 })}
                      </p>
                      <h2
                        id={`module-${module.id}`}
                        className="mt-1 text-h3 font-semibold text-foreground"
                      >
                        {module.title}
                      </h2>
                      <p className="mt-2 text-small text-muted-foreground">{module.description}</p>
                    </div>
                    <div className="w-full shrink-0 rounded-lg border border-border bg-background p-3.5 lg:w-64">
                      <div className="flex items-center justify-between gap-2 text-caption font-semibold text-muted-foreground">
                        <span>{t("moduleProgressLabel")}</span>
                        <span>{module.progressPercent}%</span>
                      </div>
                      <Progress
                        value={module.progressPercent}
                        aria-label={`${module.title} — ${t("moduleProgressLabel")}`}
                        className="mt-2"
                      />
                      <p className="mt-2 text-caption text-muted-foreground">
                        {t("moduleProgress", {
                          completed: module.completedCount,
                          total: module.totalCount,
                        })}
                      </p>
                    </div>
                  </div>
                </div>

                <ul className="divide-y divide-border">
                  {module.lessons.map((lesson, lessonIndex) => (
                    <li key={lesson.id} className="p-5 sm:p-6">
                      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span
                            aria-hidden="true"
                            className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-secondary font-latin text-caption font-semibold text-primary"
                          >
                            {moduleIndex + 1}.{lessonIndex + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-body font-semibold text-foreground">
                                {lesson.title}
                              </h3>
                              <Badge
                                variant={
                                  lesson.status === "COMPLETED"
                                    ? "success"
                                    : lesson.status === "IN_PROGRESS"
                                      ? "warning"
                                      : "secondary"
                                }
                              >
                                {lesson.status === "COMPLETED" ? (
                                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                ) : null}
                                {statusLabel[lesson.status]}
                              </Badge>
                            </div>
                            <p className="mt-1.5 text-small text-muted-foreground">
                              {lesson.summary}
                            </p>
                            <p className="mt-2 text-caption text-muted-foreground">
                              {t("duration", { minutes: lesson.durationMinutes })}
                              {lesson.lastAccessedAt
                                ? ` · ${t("lastAccessed", {
                                    date: formatDate(lesson.lastAccessedAt, locale),
                                  })}`
                                : ""}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {lesson.status === "COMPLETED" ? (
                            <Link
                              href={`/student/lessons/${lesson.slug}`}
                              className={buttonVariants({ variant: "outline", size: "sm" })}
                            >
                              <span>{t("review")}</span>
                              <ArrowRight className="flip-in-rtl" aria-hidden="true" />
                            </Link>
                          ) : (
                            <form action={startLessonAndOpenAction}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="slug" value={lesson.slug} />
                              <SubmitButton
                                variant={lesson.status === "IN_PROGRESS" ? "default" : "outline"}
                                size="sm"
                                pendingLabel={t("opening")}
                              >
                                {lesson.status === "IN_PROGRESS" ? t("continue") : t("start")}
                              </SubmitButton>
                            </form>
                          )}
                        </div>
                      </div>
                      {lesson.status === "IN_PROGRESS" ? (
                        <div className="mt-4 md:ms-11">
                          <Progress
                            value={lesson.progressPercentage}
                            aria-label={`${lesson.title} — ${t("lessonProgressLabel")}`}
                          />
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
