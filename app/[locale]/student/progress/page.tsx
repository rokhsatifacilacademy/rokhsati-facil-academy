import type { Metadata } from "next";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Target,
  Trophy,
} from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import { getStudentProgressData } from "@/lib/data/learning";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Student.meta");

  return {
    title: t("progress"),
    robots: { index: false, follow: false },
  };
}

export default async function StudentProgressPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("Student.progress");
  const tLessons = await getTranslations("Student.lessons");
  const { library, tests } = await getStudentProgressData(locale);

  const statusLabel = {
    NOT_STARTED: tLessons("notStarted"),
    IN_PROGRESS: tLessons("inProgress"),
    COMPLETED: tLessons("completed"),
  } as const;

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <section
        aria-labelledby="overall-progress-title"
        className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
      >
        <Card className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
            >
              <Target className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="overall-progress-title" className="text-h3 font-semibold text-foreground">
                {t("overallTitle")}
              </h2>
              <p className="mt-1 text-small text-muted-foreground">
                {t("overallHint", {
                  completed: library.completedLessons,
                  total: library.totalLessons,
                })}
              </p>
            </div>
            <p className="text-h2 font-semibold text-primary">{library.overallPercent}%</p>
          </div>
          <Progress
            value={library.overallPercent}
            aria-label={t("overallTitle")}
            className="mt-5 h-3"
          />
        </Card>

        <div className="grid grid-cols-2 gap-4">
          <Card className="p-4">
            <div className="flex items-center gap-2 text-caption font-semibold text-muted-foreground">
              <BookOpen className="size-4 text-primary" aria-hidden="true" />
              <span>{t("summaryLessons")}</span>
            </div>
            <p className="mt-2 text-h2 font-semibold text-foreground">
              {library.completedLessons} / {library.totalLessons}
            </p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 text-caption font-semibold text-muted-foreground">
              <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
              <span>{t("summaryRemaining")}</span>
            </div>
            <p className="mt-2 text-h2 font-semibold text-foreground">{library.remainingLessons}</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 text-caption font-semibold text-muted-foreground">
              <ClipboardCheck className="size-4 text-primary" aria-hidden="true" />
              <span>{t("summaryTests")}</span>
            </div>
            <p className="mt-2 text-h2 font-semibold text-foreground">{tests.completedTests}</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 text-caption font-semibold text-muted-foreground">
              <Trophy className="size-4 text-warning" aria-hidden="true" />
              <span>{t("summaryBest")}</span>
            </div>
            <p className="mt-2 text-h2 font-semibold text-foreground">
              {tests.bestScorePercent === null ? "—" : `${tests.bestScorePercent}%`}
            </p>
          </Card>
        </div>
      </section>

      <section aria-labelledby="modules-progress-title">
        <h2 id="modules-progress-title" className="text-h2 font-semibold text-foreground">
          {t("modulesTitle")}
        </h2>
        <p className="mt-2 max-w-2xl text-body text-muted-foreground">{t("modulesDescription")}</p>

        {library.modules.length === 0 ? (
          <Card className="mt-5 p-6 text-small text-muted-foreground">{t("lessonsEmpty")}</Card>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {library.modules.map((module) => (
              <Card key={module.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-body font-semibold text-foreground">{module.title}</h3>
                  <span className="text-small font-semibold text-primary">
                    {module.progressPercent}%
                  </span>
                </div>
                <Progress
                  value={module.progressPercent}
                  aria-label={`${module.title} — ${t("moduleProgressLabel")}`}
                  className="mt-3"
                />
                <p className="mt-2 text-caption text-muted-foreground">
                  {t("moduleProgress", {
                    completed: module.completedCount,
                    total: module.totalCount,
                  })}
                </p>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="lessons-status-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="lessons-status-title" className="text-h2 font-semibold text-foreground">
              {t("lessonsTitle")}
            </h2>
          </div>
          <Link
            href="/student/lessons"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "self-start")}
          >
            <span>{t("openLessons")}</span>
            <ArrowRight className="flip-in-rtl" aria-hidden="true" />
          </Link>
        </div>

        {library.lessons.length === 0 ? (
          <Card className="mt-5 p-6 text-small text-muted-foreground">{t("lessonsEmpty")}</Card>
        ) : (
          <Card className="mt-5 overflow-hidden">
            <ul className="divide-y divide-border">
              {library.lessons.map((lesson) => (
                <li
                  key={lesson.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-caption text-muted-foreground">{lesson.moduleTitle}</p>
                    <p className="text-small font-semibold text-foreground">{lesson.title}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {lesson.completedAt ? (
                      <span className="text-caption text-muted-foreground">
                        {t("completedOn", { date: formatDate(lesson.completedAt, locale) })}
                      </span>
                    ) : null}
                    <Badge
                      variant={
                        lesson.status === "COMPLETED"
                          ? "success"
                          : lesson.status === "IN_PROGRESS"
                            ? "warning"
                            : "secondary"
                      }
                    >
                      {statusLabel[lesson.status]}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <section aria-labelledby="test-results-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="test-results-title" className="text-h2 font-semibold text-foreground">
              {t("testsTitle")}
            </h2>
            <p className="mt-2 text-body text-muted-foreground">{t("testsDescription")}</p>
          </div>
          <Link
            href="/student/tests"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "self-start")}
          >
            <span>{t("openTests")}</span>
            <ArrowRight className="flip-in-rtl" aria-hidden="true" />
          </Link>
        </div>

        {tests.tests.length === 0 ? (
          <Card className="mt-5 p-6 text-small text-muted-foreground">{t("testsEmpty")}</Card>
        ) : (
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            {tests.tests.map((test) => (
              <Card key={test.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-body font-semibold text-foreground">{test.title}</h3>
                    <p className="mt-1 text-caption text-muted-foreground">
                      {t("attemptsCount", { count: test.attemptsCount })}
                    </p>
                  </div>
                  <BarChart3 className="size-5 shrink-0 text-primary" aria-hidden="true" />
                </div>
                <Progress
                  value={test.bestScorePercent ?? 0}
                  aria-label={`${test.title} — ${t("summaryBest")}`}
                  className="mt-4"
                />
                <p className="mt-2 text-small font-semibold text-foreground">
                  {test.bestScorePercent === null
                    ? t("noAttempts")
                    : t("bestScore", { percent: test.bestScorePercent })}
                </p>
                <p className="mt-1 text-caption text-muted-foreground">
                  {test.latestAttempt
                    ? t("lastAttempt", {
                        score: test.latestAttempt.score,
                        total: test.latestAttempt.totalQuestions,
                        percent: test.latestAttempt.percent,
                      })
                    : t("noAttempts")}
                </p>
                <Link
                  href={`/student/tests/${test.slug}`}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4")}
                >
                  <span>{t("viewTest")}</span>
                  <ArrowRight className="flip-in-rtl" aria-hidden="true" />
                </Link>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
