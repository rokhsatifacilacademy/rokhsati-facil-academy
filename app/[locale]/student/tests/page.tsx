import type { Metadata } from "next";
import { ArrowRight, ClipboardCheck, History, Target, Trophy } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getStudentTestsOverview } from "@/lib/data/learning";
import { formatDate } from "@/lib/format";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Student.meta");

  return {
    title: t("tests"),
    robots: { index: false, follow: false },
  };
}

export default async function StudentTestsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("Student.tests");
  const overview = await getStudentTestsOverview(locale);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <section aria-label={t("title")} className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-small font-medium text-muted-foreground">
                {t("completedTestsLabel")}
              </p>
              <p className="mt-2 text-h2 font-semibold text-foreground">
                {overview.completedTests}
              </p>
            </div>
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <ClipboardCheck className="size-5" />
            </span>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-small font-medium text-muted-foreground">
                {t("bestScoreLabelLong")}
              </p>
              <p className="mt-2 text-h2 font-semibold text-foreground">
                {overview.bestScorePercent === null ? "—" : `${overview.bestScorePercent}%`}
              </p>
            </div>
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
            >
              <Trophy className="size-5" />
            </span>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-small font-medium text-muted-foreground">
                {t("latestResultLabel")}
              </p>
              {overview.latestAttempt ? (
                <p className="mt-2 text-h3 font-semibold text-foreground">
                  {overview.latestAttempt.percent}%{" "}
                  <span className="text-small font-medium text-muted-foreground">
                    ({overview.latestAttempt.score}/{overview.latestAttempt.totalQuestions})
                  </span>
                </p>
              ) : (
                <p className="mt-2 text-h3 font-semibold text-muted-foreground">—</p>
              )}
            </div>
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <Target className="size-5" />
            </span>
          </div>
        </Card>
      </section>

      <section aria-labelledby="available-tests-title">
        <h2 id="available-tests-title" className="text-h2 font-semibold text-foreground">
          {t("availableTitle")}
        </h2>
        <p className="mt-2 max-w-2xl text-body text-muted-foreground">
          {t("availableDescription")}
        </p>

        {overview.tests.length === 0 ? (
          <Card className="mt-5 p-6 text-small text-muted-foreground">{t("empty")}</Card>
        ) : (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {overview.tests.map((test) => (
              <Card key={test.id} className="flex flex-col p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Badge variant={test.kind === "MOCK_EXAM" ? "accent" : "secondary"}>
                      {test.kind === "MOCK_EXAM" ? t("mockExam") : t("practice")}
                    </Badge>
                    <h3 className="mt-2 text-h3 font-semibold text-foreground">{test.title}</h3>
                  </div>
                  <span className="text-caption font-semibold text-muted-foreground">
                    {t("questionsCount", { count: test.questionCount })}
                  </span>
                </div>
                <p className="mt-2 flex-1 text-small text-muted-foreground">{test.description}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-border bg-background p-3 text-small">
                  <div>
                    <dt className="text-caption text-muted-foreground">{t("bestScoreLabel")}</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {test.bestScorePercent === null
                        ? t("noAttempts")
                        : `${test.bestScorePercent}%`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted-foreground">{t("attemptsLabel")}</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">{test.attemptsCount}</dd>
                  </div>
                </dl>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Link
                    href={`/student/tests/${test.slug}`}
                    className={buttonVariants({ variant: "default", size: "sm" })}
                  >
                    <span>{test.attemptsCount > 0 ? t("retake") : t("start")}</span>
                    <ArrowRight className="flip-in-rtl" aria-hidden="true" />
                  </Link>
                  {test.latestAttempt ? (
                    <Link
                      href={`/student/tests/${test.slug}/result/${test.latestAttempt.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {t("viewResult")}
                    </Link>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="history-title">
        <div className="flex items-center gap-2">
          <History className="size-5 text-primary" aria-hidden="true" />
          <h2 id="history-title" className="text-h2 font-semibold text-foreground">
            {t("historyTitle")}
          </h2>
        </div>
        <p className="mt-2 max-w-2xl text-body text-muted-foreground">{t("historyDescription")}</p>

        {overview.attempts.length === 0 ? (
          <Card className="mt-5 p-6 text-small text-muted-foreground">{t("emptyResults")}</Card>
        ) : (
          <Card className="mt-5 overflow-hidden">
            <ul className="divide-y divide-border">
              {overview.attempts.map((attempt) => (
                <li
                  key={attempt.id}
                  className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-body font-semibold text-foreground">{attempt.testTitle}</p>
                      <Badge variant={attempt.kind === "MOCK_EXAM" ? "accent" : "secondary"}>
                        {attempt.kind === "MOCK_EXAM" ? t("mockExam") : t("practice")}
                      </Badge>
                    </div>
                    <p className="mt-1 text-caption text-muted-foreground">
                      {t("completedAt", { date: formatDate(attempt.completedAt, locale) })}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-end">
                      <p className="text-h3 font-semibold text-primary">{attempt.percent}%</p>
                      <p className="text-caption text-muted-foreground">
                        {t("scoreValue", {
                          score: attempt.score,
                          total: attempt.totalQuestions,
                        })}
                      </p>
                    </div>
                    <Link
                      href={`/student/tests/${attempt.testSlug}/result/${attempt.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {t("viewResult")}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
