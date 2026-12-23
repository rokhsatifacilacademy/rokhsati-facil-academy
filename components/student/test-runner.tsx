"use client";

import * as React from "react";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";

import { submitTestAction } from "@/app/actions/learning";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useRouter } from "@/i18n/navigation";

type TestQuestion = {
  id: string;
  text: string;
  options: Array<{ id: string; text: string }>;
};

type TestRunnerProps = {
  locale: string;
  slug: string;
  questions: TestQuestion[];
};

type SubmitErrorCode = "unauthorized" | "incomplete" | "notFound" | "unexpected";

function TestRunner({ locale, slug, questions }: TestRunnerProps) {
  const t = useTranslations("Student.tests");
  const router = useRouter();
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<SubmitErrorCode | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const answeredCount = questions.filter((question) => Boolean(answers[question.id])).length;
  const progressPercent =
    questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isPending) {
      return;
    }

    const missing = questions.find((question) => !answers[question.id]);
    if (missing) {
      setError("incomplete");
      const fieldset = document.getElementById(`question-${missing.id}`);
      fieldset?.scrollIntoView({ behavior: "smooth", block: "center" });
      fieldset?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus({
        preventScroll: true,
      });
      return;
    }

    setError(null);

    startTransition(async () => {
      try {
        const result = await submitTestAction({ locale, slug, answers });
        if (!result.ok) {
          setError(result.error === "unexpected" ? "unexpected" : result.error);
          return;
        }
        router.push(`/student/tests/${slug}/result/${result.attemptId}`);
      } catch (caught) {
        unstable_rethrow(caught);
        setError("unexpected");
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-small font-semibold text-foreground">
            {t("answeredProgress", { answered: answeredCount, total: questions.length })}
          </p>
          <span className="text-caption font-semibold text-muted-foreground">
            {progressPercent}%
          </span>
        </div>
        <Progress
          value={progressPercent}
          aria-label={t("answeredProgressLabel")}
          className="mt-3"
        />
      </Card>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-4 text-small text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="font-medium">{t(`errors.${error}`)}</p>
        </div>
      ) : null}

      <ol className="flex flex-col gap-5">
        {questions.map((question, questionIndex) => (
          <li key={question.id}>
            <Card className="p-5 sm:p-6">
              <fieldset id={`question-${question.id}`} className="min-w-0">
                <legend className="w-full text-start">
                  <span className="block text-caption font-semibold text-primary uppercase">
                    {t("questionNumber", { number: questionIndex + 1 })}
                  </span>
                  <span className="mt-1.5 block text-body-lg font-semibold text-foreground">
                    {question.text}
                  </span>
                </legend>
                <div className="mt-4 flex flex-col gap-2.5">
                  {question.options.map((option) => {
                    const inputId = `option-${question.id}-${option.id}`;
                    const isSelected = answers[question.id] === option.id;

                    return (
                      <label
                        key={option.id}
                        htmlFor={inputId}
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 text-body transition-colors ${
                          isSelected
                            ? "border-primary bg-secondary text-foreground"
                            : "border-border bg-surface text-foreground hover:bg-muted"
                        }`}
                      >
                        <input
                          id={inputId}
                          type="radio"
                          name={question.id}
                          value={option.id}
                          checked={isSelected}
                          onChange={() => {
                            setAnswers((current) => ({ ...current, [question.id]: option.id }));
                            if (error) setError(null);
                          }}
                          disabled={isPending}
                          className="mt-1 size-4 shrink-0 accent-primary"
                        />
                        <span className="min-w-0">{option.text}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </Card>
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-small text-muted-foreground">{t("submitHint")}</p>
        <Button type="submit" size="lg" disabled={isPending} aria-busy={isPending}>
          {isPending ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <CircleAlert className="hidden" aria-hidden="true" />
          )}
          <span>{isPending ? t("submitting") : t("submit")}</span>
        </Button>
      </div>
    </form>
  );
}

export { TestRunner };
