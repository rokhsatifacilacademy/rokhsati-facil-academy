"use client";

import * as React from "react";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  LoaderCircle,
  PlayCircle,
  RotateCcw,
  XCircle,
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

type StudentQuestion = {
  id: string;
  questionText: string;
  explanation: string;
  correctionVideoUrl: string | null;
  position: number;
  answers: Array<{ id: string; text: string }>;
};

type QuestionFeedback = {
  questionText: string;
  selectedAnswerId: string;
  selectedAnswerText: string;
  isCorrect: boolean;
  correctAnswerId: string;
  correctAnswerText: string;
  explanation: string;
  correctionVideoUrl: string | null;
};

type QuizSubmitResponse = {
  ok: true;
  attemptId: string;
  score: number;
  totalQuestions: number;
  percent: number;
  passed: boolean;
  answers: Array<{
    questionId: string;
    questionText: string;
    selectedAnswerId: string;
    selectedAnswerText: string;
    correctAnswerId: string;
    correctAnswerText: string;
    isCorrect: boolean;
    explanation: string;
    correctionVideoUrl: string | null;
  }>;
};

type VideoQuizProps = {
  locale?: string;
  videoId: string | null;
  videoTitle: string;
  canSubmit: boolean;
  onComplete?: (result: QuizSubmitResponse) => void;
  nextVideoHref?: string | null;
  nextLessonHref?: string | null;
  hasNextVideo?: boolean;
};

export function VideoQuiz({
  locale,
  videoId,
  videoTitle,
  canSubmit,
  onComplete,
  nextVideoHref,
  nextLessonHref,
  hasNextVideo = false,
}: VideoQuizProps) {
  const t = useTranslations("videoQuiz") as (
    key: string,
    values?: Record<string, string | number | boolean>,
  ) => string;
  const [questions, setQuestions] = React.useState<StudentQuestion[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [selectedAnswers, setSelectedAnswers] = React.useState<Record<string, string>>({});
  const [validating, setValidating] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<Record<string, QuestionFeedback>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<QuizSubmitResponse | null>(null);
  const [videoModalOpen, setVideoModalOpen] = React.useState(false);
  const loadError = t("errors.loadError");
  const lastAutoPlayUrl = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!videoId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    setResult(null);
    setCurrentIndex(0);
    setSelectedAnswers({});
    setFeedback({});

    fetch(`/api/videos/${encodeURIComponent(videoId)}/questions`, {
      credentials: "same-origin",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("load_failed");
        const data = (await res.json()) as {
          ok?: boolean;
          questions?: StudentQuestion[];
        };
        if (!active) return;
        setQuestions(Array.isArray(data.questions) ? data.questions : []);
      })
      .catch(() => {
        if (!active) return;
        setError(loadError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [videoId]);

  const question = questions[currentIndex];
  const isLast = currentIndex >= questions.length - 1;
  const currentFeedback = question ? feedback[question.id] : null;
  const autoPlayCorrectionUrl =
    currentFeedback && !currentFeedback.isCorrect && currentFeedback.correctionVideoUrl
      ? currentFeedback.correctionVideoUrl
      : null;

  React.useEffect(() => {
    if (autoPlayCorrectionUrl && autoPlayCorrectionUrl !== lastAutoPlayUrl.current) {
      lastAutoPlayUrl.current = autoPlayCorrectionUrl;
      setVideoModalOpen(true);
    }
  }, [autoPlayCorrectionUrl]);

  const answered = Boolean(selectedAnswers[question?.id]) || Boolean(currentFeedback);

  const handleSelectOption = async (optionId: string) => {
    if (!question || !videoId || validating || selectedAnswers[question.id]) return;
    setSelectedAnswers((prev) => ({ ...prev, [question.id]: optionId }));
    setValidating(question.id);

    const selectedOption = question.answers.find((option) => option.id === optionId);
    try {
      const response = await fetch(`/api/videos/${encodeURIComponent(videoId)}/quiz/answer`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: question.id, selectedAnswerId: optionId }),
      });
      const payload = (await response.json()) as
        | {
            ok: true;
            isCorrect: boolean;
            correctAnswerId: string;
            correctAnswerText: string;
            explanation: string;
            correctionVideoUrl: string | null;
            selectedAnswerText: string;
          }
        | { ok: false; error: string };
      if (!response.ok || !payload.ok) {
        setError(t("errors.unexpected"));
        setValidating(null);
        return;
      }

      setFeedback((prev) => ({
        ...prev,
        [question.id]: {
          questionText: question.questionText,
          selectedAnswerId: optionId,
          selectedAnswerText: selectedOption?.text ?? payload.selectedAnswerText,
          isCorrect: payload.isCorrect,
          correctAnswerId: payload.correctAnswerId,
          correctAnswerText: payload.correctAnswerText,
          explanation: payload.explanation,
          correctionVideoUrl: payload.correctionVideoUrl,
        },
      }));
    } catch {
      setError(t("errors.unexpected"));
    } finally {
      setValidating(null);
    }
  };

  const handleContinue = () => {
    if (!question) return;
    if (currentFeedback && !currentFeedback.isCorrect) {
      // Retry the same question: clear feedback and selection.
      setFeedback((prev) => {
        const next = { ...prev };
        delete next[question.id];
        return next;
      });
      setSelectedAnswers((prev) => {
        const next = { ...prev };
        delete next[question.id];
        return next;
      });
      return;
    }
    if (isLast) {
      return;
    }
    setError(null);
    setCurrentIndex((prev) => prev + 1);
  };

  const handleFinish = async () => {
    if (!videoId || !canSubmit || submitting) return;
    const answers: Record<string, string> = {};
    for (const q of questions) {
      const selected = selectedAnswers[q.id] ?? feedback[q.id]?.selectedAnswerId;
      if (selected) answers[q.id] = selected;
    }
    if (Object.keys(answers).length !== questions.length) {
      setError(t("errors.incomplete"));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/videos/${encodeURIComponent(videoId)}/quiz/submit`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const payload = (await response.json()) as QuizSubmitResponse | { ok: false; error: string };
      if (!response.ok || !payload.ok) {
        setError(
          payload && !payload.ok && payload.error === "unauthorized"
            ? t("errors.unauthorized")
            : t("errors.submitError"),
        );
        return;
      }
      setResult(payload);
      onComplete?.(payload);
    } catch {
      setError(t("errors.submitError"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryQuiz = () => {
    setResult(null);
    setCurrentIndex(0);
    setSelectedAnswers({});
    setFeedback({});
    setError(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-border/70 bg-surface p-8 text-small text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        <span>{t("loading")}</span>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-center gap-3 rounded-2xl border border-destructive-border bg-destructive-soft p-5 text-small text-destructive"
      >
        <CircleAlert className="size-5 shrink-0" aria-hidden="true" />
        <span>{error}</span>
      </div>
    );
  }

  if (questions.length === 0) {
    return null;
  }

  // ---------------- Result / review screen ----------------
  if (result) {
    return (
      <section
        aria-label={t("resultTitle")}
        className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <span
            className={cn(
              "flex size-14 items-center justify-center rounded-full",
              result.passed ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
            )}
          >
            {result.passed ? (
              <CheckCircle2 className="size-7" aria-hidden="true" />
            ) : (
              <XCircle className="size-7" aria-hidden="true" />
            )}
          </span>
          <h2 className="text-h2 font-semibold text-foreground">
            {result.passed ? t("passedTitle") : t("failedTitle")}
          </h2>
          <p className="text-body text-muted-foreground">
            {t("scoreLabel")}{" "}
            <span className="font-semibold text-foreground">
              {result.score} / {result.totalQuestions}
            </span>
            {" ("}
            {result.percent}%{")"}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="text-body font-semibold text-foreground">{t("reviewTitle")}</h3>
          <div className="flex flex-col gap-2">
            {result.answers.map((item, index) => (
              <div
                key={item.questionId}
                className={cn(
                  "flex flex-col gap-2 rounded-xl border p-4 sm:p-5",
                  item.isCorrect
                    ? "border-success/40 bg-success-soft/40"
                    : "border-destructive/40 bg-destructive-soft/40",
                )}
              >
                <div className="flex items-center justify-between gap-2 text-caption text-muted-foreground">
                  <span>{t("reviewOf", { c: index + 1, t: result.answers.length })}</span>
                  <span
                    className={cn(
                      "font-semibold",
                      item.isCorrect ? "text-success" : "text-destructive",
                    )}
                  >
                    {item.isCorrect ? t("correct") : t("incorrect")}
                  </span>
                </div>
                <p className="text-body font-medium text-foreground">{item.questionText}</p>
                <div className="flex flex-col gap-2 text-small">
                  <div className="rounded-lg border px-4 py-3">
                    <span className="text-caption font-medium text-muted-foreground">
                      {t("yourAnswer")}:
                    </span>{" "}
                    <span className={cn("font-medium", !item.isCorrect ? "text-destructive" : "")}>
                      {item.selectedAnswerText}
                    </span>
                  </div>
                  {!item.isCorrect && (
                    <div className="rounded-lg border border-success/40 bg-success-soft/60 px-4 py-3 text-foreground">
                      <span className="text-caption font-medium text-muted-foreground">
                        {t("correctAnswer")}:
                      </span>{" "}
                      {item.correctAnswerText}
                    </div>
                  )}
                  {item.explanation && (
                    <div className="rounded-lg border border-border bg-surface p-4 text-small text-muted-foreground">
                      <p className="mb-1 font-semibold text-foreground">{t("explanation")}</p>
                      <p>{item.explanation}</p>
                    </div>
                  )}
                  {!item.isCorrect && item.correctionVideoUrl && (
                    <div className="mt-3 flex flex-col gap-2">
                      <p className="flex items-center gap-1.5 text-caption font-semibold text-primary">
                        <PlayCircle className="size-4" aria-hidden="true" />
                        {t("correctionVideo")}
                      </p>
                      <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
                        <video
                          controls
                          playsInline
                          autoPlay
                          src={item.correctionVideoUrl}
                          className="size-full object-contain"
                          aria-label={t("correctionVideo")}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 sm:justify-end">
          <Button type="button" variant="outline" onClick={handleRetryQuiz}>
            <RotateCcw className="size-4" aria-hidden="true" />
            <span>{t("retry")}</span>
          </Button>
          {result.passed && nextLessonHref ? (
            <Link href={nextLessonHref} className={buttonVariants({ size: "default" })}>
              <span>{t("nextVideo")}</span>
              <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
            </Link>
          ) : hasNextVideo && nextVideoHref ? (
            <Link href={nextVideoHref} className={buttonVariants({ size: "default" })}>
              <span>{t("nextVideo")}</span>
              <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </section>
    );
  }

  // ---------------- Question screen ----------------
  const progressValue = questions.length
    ? Math.round(((currentIndex + 1) / questions.length) * 100)
    : 0;

  return (
    <section
      aria-label={`${t("title")}: ${videoTitle}`}
      className="flex min-w-0 flex-col gap-5 overflow-hidden rounded-2xl border border-border bg-surface p-4 shadow-sm sm:gap-6 sm:p-8"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-h3 font-semibold text-foreground">{t("title")}</h2>
          <span className="text-caption font-semibold text-muted-foreground">
            {t("questionOf", { c: currentIndex + 1, t: questions.length })}
          </span>
        </div>
        <Progress value={progressValue} aria-label={t("title")} className="h-1.5" />
      </div>

      {currentFeedback ? (
        <div className="flex flex-col gap-3 rounded-xl border p-4 sm:p-5">
          <div
            className={cn(
              "flex items-center gap-2",
              currentFeedback.isCorrect
                ? "border-success/40 bg-success-soft/40 text-success"
                : "border-destructive/40 bg-destructive-soft/40 text-destructive",
            )}
          >
            {currentFeedback.isCorrect ? (
              <CheckCircle2 className="size-5" aria-hidden="true" />
            ) : (
              <XCircle className="size-5" aria-hidden="true" />
            )}
            <span className="font-semibold">
              {currentFeedback.isCorrect ? t("answerCorrect") : t("answerIncorrect")}
            </span>
          </div>
          <p className="text-body font-medium text-foreground">{currentFeedback.questionText}</p>
          <div className="flex flex-col gap-2 text-small">
            <div className="rounded-lg border px-4 py-3">
              <span className="text-caption font-medium text-muted-foreground">
                {t("yourAnswer")}:
              </span>{" "}
              <span
                className={cn("font-medium", !currentFeedback.isCorrect ? "text-destructive" : "")}
              >
                {currentFeedback.selectedAnswerText}
              </span>
            </div>
            {!currentFeedback.isCorrect && (
              <div className="rounded-lg border border-success/40 bg-success-soft/60 px-4 py-3 text-foreground">
                <span className="text-caption font-medium text-muted-foreground">
                  {t("correctAnswer")}:
                </span>{" "}
                {currentFeedback.correctAnswerText}
              </div>
            )}
            {currentFeedback.explanation && (
              <div className="rounded-lg border border-border bg-surface p-4 text-small text-muted-foreground">
                <p className="mb-1 font-semibold text-foreground">{t("explanation")}</p>
                <p>{currentFeedback.explanation}</p>
              </div>
            )}
            {autoPlayCorrectionUrl && (
              <Dialog open={videoModalOpen} onOpenChange={setVideoModalOpen}>
                <DialogContent className="max-w-3xl gap-3 p-4 sm:p-6">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-h3">
                      <PlayCircle className="size-5 text-primary" aria-hidden="true" />
                      <span>{t("explanationModalTitle")}</span>
                    </DialogTitle>
                    <DialogDescription className="text-small text-muted-foreground">
                      {t("explanationModalSubtitle")}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
                    {autoPlayCorrectionUrl.includes("drive.google.com") ? (
                      <iframe
                        key={currentFeedback.correctAnswerId}
                        src={
                          autoPlayCorrectionUrl.includes("?")
                            ? `${autoPlayCorrectionUrl}&autoplay=1`
                            : `${autoPlayCorrectionUrl}?autoplay=1`
                        }
                        title={t("correctionVideo")}
                        allow="autoplay; fullscreen; picture-in-picture"
                        allowFullScreen
                        className="size-full border-0"
                      />
                    ) : (
                      <video
                        key={currentFeedback.correctAnswerId}
                        controls
                        playsInline
                        autoPlay
                        src={autoPlayCorrectionUrl}
                        className="size-full object-contain"
                        aria-label={t("correctionVideo")}
                      />
                    )}
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="default"
                      onClick={() => setVideoModalOpen(false)}
                    >
                      {t("closeModal")}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleContinue()}
              disabled={validating !== null}
            >
              {!currentFeedback.isCorrect ? t("retryQuestion") : t("continueNext")}
            </Button>
            {isLast ? (
              <Button
                type="button"
                disabled={validating !== null || !canSubmit}
                onClick={() => handleFinish()}
                className={buttonVariants({ size: "sm" })}
              >
                {submitting ? (
                  <>
                    <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                    <span>{t("validating")}</span>
                  </>
                ) : (
                  <>
                    <span>{t("finish")}</span>
                    <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                  </>
                )}
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <p className="text-body-lg leading-relaxed font-medium text-foreground">
            {question.questionText}
          </p>

          <div className="flex flex-col gap-3" role="radiogroup" aria-label={question.questionText}>
            {question.answers.map((answer, idx) => {
              const isSelected = selectedAnswers[question.id] === answer.id;
              const letter = String.fromCharCode(65 + idx);
              return (
                <button
                  key={answer.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => void handleSelectOption(answer.id)}
                  disabled={validating === question.id || answeringDisabled()}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-4 rounded-xl border px-4 py-3.5 text-start transition-all duration-150 select-none",
                    isSelected
                      ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary/20"
                      : "border-border bg-background text-foreground hover:border-border/80 hover:bg-muted/40",
                    validating === question.id ? "pointer-events-none opacity-70" : "",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full text-caption font-semibold transition-colors",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground",
                    )}
                  >
                    {letter}
                  </span>
                  <span className="text-body">{answer.text}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={currentIndex === 0 || validating !== null}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="w-full justify-center sm:w-auto"
            >
              {t("previous")}
            </Button>

            <Button
              type="button"
              disabled={!answered || validating !== null || (isLast && !canSubmit)}
              onClick={() => (isLast ? void handleFinish() : void handleContinue())}
              className="w-full justify-center sm:w-auto"
            >
              {validating !== null ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  <span>{t("validating")}</span>
                </>
              ) : isLast ? (
                <>
                  <span className="truncate">{t("finish")}</span>
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                </>
              ) : (
                <>
                  <span>{t("next")}</span>
                  <ArrowRight className="flip-in-rtl size-4 shrink-0" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

function answeringDisabled(): boolean {
  return false;
}
