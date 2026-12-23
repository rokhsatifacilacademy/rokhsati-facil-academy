import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3, Info, ListChecks } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { completeLessonAction } from "@/app/actions/learning";
import { SubmitButton } from "@/components/shared/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import { getLessonDetail } from "@/lib/data/learning";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Student.lessons");
  return {
    title: t("title"),
    description: t("description"),
    robots: { index: false, follow: false },
  };
}

export default async function StudentLessonDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ completed?: string }>;
}) {
  const { locale, slug } = await params;
  const query = await searchParams;
  const t = await getTranslations("Student.lessons");
  const result = await getLessonDetail(locale, slug);

  if (!result) {
    notFound();
  }

  const { lesson, previousLesson, nextLesson } = result;
  const justCompleted = query.completed === "1";
  const paragraphs = lesson.content
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/student/lessons"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2")}
        >
          <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
          <span>{t("backToLessons")}</span>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <article className="min-w-0">
          <Card className="p-5 sm:p-8">
            <p className="text-overline font-semibold text-primary uppercase">
              {lesson.moduleTitle}
            </p>
            <h1 className="mt-2 text-h1 font-semibold text-foreground">{lesson.title}</h1>
            <p className="mt-4 text-body-lg text-muted-foreground">{lesson.summary}</p>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  lesson.status === "COMPLETED"
                    ? "success"
                    : lesson.status === "IN_PROGRESS"
                      ? "warning"
                      : "secondary"
                }
              >
                {lesson.status === "COMPLETED"
                  ? t("completed")
                  : lesson.status === "IN_PROGRESS"
                    ? t("inProgress")
                    : t("notStarted")}
              </Badge>
              <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
                <Clock3 className="size-4" aria-hidden="true" />
                {t("duration", { minutes: lesson.durationMinutes })}
              </span>
            </div>

            <div className="mt-6 border-t border-border pt-6">
              <div className="flex flex-col gap-4 text-body leading-relaxed text-foreground">
                {paragraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </div>

            {justCompleted ? (
              <div
                role="status"
                className="mt-7 flex items-start gap-3 rounded-lg border border-success-border bg-success-soft p-4 text-small text-foreground"
              >
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
                <p className="font-medium">{t("completedNotice")}</p>
              </div>
            ) : null}

            <div className="mt-7 flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-caption font-semibold text-muted-foreground">
                  {t("lessonProgressLabel")}
                </p>
                <Progress
                  value={lesson.status === "COMPLETED" ? 100 : lesson.progressPercentage}
                  aria-label={t("lessonProgressLabel")}
                  className="mt-2 w-full sm:w-60"
                />
              </div>
              {lesson.status === "COMPLETED" ? (
                <p className="flex items-center gap-2 text-small font-semibold text-success">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  <span>{t("alreadyCompleted")}</span>
                </p>
              ) : (
                <form action={completeLessonAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="slug" value={lesson.slug} />
                  <SubmitButton size="lg" pendingLabel={t("savingComplete")}>
                    <CheckCircle2 aria-hidden="true" />
                    {t("markComplete")}
                  </SubmitButton>
                </form>
              )}
            </div>
          </Card>

          <nav
            aria-label={t("lessonNavigationLabel")}
            className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-stretch sm:justify-between"
          >
            {previousLesson ? (
              <Link
                href={`/student/lessons/${previousLesson.slug}`}
                className="group flex min-w-0 flex-1 flex-col gap-1 rounded-xl border border-border bg-surface p-4 transition-colors hover:bg-muted"
              >
                <span className="flex items-center gap-2 text-caption font-semibold text-muted-foreground">
                  <ArrowLeft className="flip-in-rtl size-4" aria-hidden="true" />
                  {t("previousLesson")}
                </span>
                <span className="truncate text-small font-semibold text-foreground">
                  {previousLesson.title}
                </span>
              </Link>
            ) : (
              <span className="hidden sm:block sm:flex-1" />
            )}
            {nextLesson ? (
              <Link
                href={`/student/lessons/${nextLesson.slug}`}
                className="group flex min-w-0 flex-1 flex-col gap-1 rounded-xl border border-border bg-surface p-4 text-end transition-colors hover:bg-muted"
              >
                <span className="flex items-center justify-end gap-2 text-caption font-semibold text-muted-foreground">
                  {t("nextLesson")}
                  <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
                </span>
                <span className="truncate text-small font-semibold text-foreground">
                  {nextLesson.title}
                </span>
              </Link>
            ) : null}
          </nav>
        </article>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <ListChecks className="size-5 text-primary" aria-hidden="true" />
              <h2 className="text-body font-semibold text-foreground">{t("howToTitle")}</h2>
            </div>
            <ol className="mt-3 flex flex-col gap-2.5 text-small text-muted-foreground">
              <li className="flex gap-2">
                <span className="font-latin font-semibold text-primary">1.</span>
                <span>{t("howToStepOne")}</span>
              </li>
              <li className="flex gap-2">
                <span className="font-latin font-semibold text-primary">2.</span>
                <span>{t("howToStepTwo")}</span>
              </li>
              <li className="flex gap-2">
                <span className="font-latin font-semibold text-primary">3.</span>
                <span>{t("howToStepThree")}</span>
              </li>
            </ol>
          </Card>

          <Card className="p-5">
            <p className="text-small font-semibold text-foreground">{t("moduleLabelPlain")}</p>
            <p className="mt-1 text-small text-muted-foreground">{lesson.moduleDescription}</p>
            <Link
              href="/student/tests"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4 w-full")}
            >
              <span>{t("relatedTest")}</span>
              <ArrowRight className="flip-in-rtl" aria-hidden="true" />
            </Link>
          </Card>

          <p className="flex items-start gap-2 px-1 text-caption text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t("academicNote")}</span>
          </p>
        </aside>
      </div>
    </div>
  );
}
