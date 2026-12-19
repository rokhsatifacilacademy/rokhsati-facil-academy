import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CheckCircle2, CircleX, Lightbulb, Trophy } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getAttemptResult } from "@/lib/data/learning";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Student.tests");
  return {
    title: t("resultTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function StudentTestResultPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string; attemptId: string }>;
}) {
  const { locale, slug, attemptId } = await params;
  const t = await getTranslations("Student.tests");
  const result = await getAttemptResult(locale, slug, attemptId);

  if (!result) {
    notFound();
  }

  const { attempt, answers } = result;
  const correctCount = answers.filter((answer) => answer.isCorrect).length;
  const incorrectCount = answers.length - correctCount;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/student/tests/${attempt.testSlug}`}
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2")}
        >
          <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
          <span>{t("backToTest")}</span>
        </Link>
      </div>

      <Card className="p-5 sm:p-7">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <Badge variant={attempt.kind === "MOCK_EXAM" ? "accent" : "secondary"}>
              {attempt.kind === "MOCK_EXAM" ? t("mockExam") : t("practice")}
            </Badge>
            <h1 className="mt-3 text-h2 font-semibold text-foreground">
              {t("resultTitle")}: {attempt.testTitle}
            </h1>
            <p className="mt-2 text-small text-muted-foreground">
              {t("completedAt", { date: formatDate(attempt.completedAt, locale) })}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant="success">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                {t("correctCount", { count: correctCount })}
              </Badge>
              <Badge variant={incorrectCount > 0 ? "destructive" : "secondary"}>
                <CircleX className="size-3.5" aria-hidden="true" />
                {t("incorrectCount", { count: incorrectCount })}
              </Badge>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4 rounded-xl border border-border bg-background p-5">
            <span
              aria-hidden="true"
              className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground"
            >
              <Trophy className="size-6" />
            </span>
            <div>
              <p className="text-caption font-semibold text-muted-foreground uppercase">
                {t("scoreLabel")}
              </p>
              <p className="mt-1 text-h2 font-semibold text-foreground">
                {t("scoreValue", { score: attempt.score, total: attempt.totalQuestions })}
              </p>
              <p className="text-small font-semibold text-primary">{attempt.percent}%</p>
            </div>
          </div>
        </div>
      </Card>

      <section aria-labelledby="answers-review-title">
        <h2 id="answers-review-title" className="text-h2 font-semibold text-foreground">
          {t("reviewTitle")}
        </h2>
        <p className="mt-2 text-body text-muted-foreground">{t("reviewDescription")}</p>

        <ol className="mt-5 flex flex-col gap-4">
          {answers.map((answer, index) => (
            <li key={answer.questionId}>
              <Card
                className={cn(
                  "p-5 sm:p-6",
                  answer.isCorrect ? "border-success-border" : "border-destructive-border",
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                      answer.isCorrect
                        ? "bg-success-soft text-success"
                        : "bg-destructive-soft text-destructive",
                    )}
                  >
                    {answer.isCorrect ? (
                      <CheckCircle2 className="size-4.5" />
                    ) : (
                      <CircleX className="size-4.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-caption font-semibold text-muted-foreground uppercase">
                      {t("questionNumber", { number: index + 1 })}
                    </p>
                    <h3 className="mt-1 text-body-lg font-semibold text-foreground">
                      {answer.questionText}
                    </h3>
                    <p
                      className={cn(
                        "mt-2 text-small font-semibold",
                        answer.isCorrect ? "text-success" : "text-destructive",
                      )}
                    >
                      {answer.isCorrect ? t("resultCorrect") : t("resultIncorrect")}
                    </p>

                    <dl className="mt-4 grid gap-3 rounded-lg border border-border bg-background p-4 text-small">
                      <div>
                        <dt className="text-caption font-semibold text-muted-foreground">
                          {t("yourAnswer")}
                        </dt>
                        <dd className="mt-0.5 text-foreground">{answer.selectedOptionText}</dd>
                      </div>
                      {!answer.isCorrect ? (
                        <div>
                          <dt className="text-caption font-semibold text-muted-foreground">
                            {t("correctAnswer")}
                          </dt>
                          <dd className="mt-0.5 font-semibold text-success">
                            {answer.correctOptionText}
                          </dd>
                        </div>
                      ) : null}
                      <div className="border-t border-border pt-3">
                        <dt className="flex items-center gap-1.5 text-caption font-semibold text-muted-foreground">
                          <Lightbulb className="size-4 text-warning" aria-hidden="true" />
                          {t("explanation")}
                        </dt>
                        <dd className="mt-1 text-foreground">{answer.explanation}</dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href={`/student/tests/${attempt.testSlug}`}
          className={buttonVariants({ variant: "default" })}
        >
          <span>{t("retake")}</span>
          <ArrowRight className="flip-in-rtl" aria-hidden="true" />
        </Link>
        <Link href="/student/tests" className={buttonVariants({ variant: "outline" })}>
          {t("allResults")}
        </Link>
        <Link href="/student/progress" className={buttonVariants({ variant: "ghost" })}>
          {t("viewProgress")}
        </Link>
      </div>
    </div>
  );
}
