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

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

type StudentQuestion = {
  id: string;
  questionText: string;
  explanation: string;
  correctionVideoUrl: string | null;
  position: number;
  answers: Array<{ id: string; text: string }>;
};

type GradedQuestion = {
  questionId: string;
  questionText: string;
  selectedAnswerId: string;
  selectedAnswerText: string;
  correctAnswerId: string;
  correctAnswerText: string;
  isCorrect: boolean;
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
  answers: GradedQuestion[];
};

type VideoQuizSectionProps = {
  videoId?: string | null;
  lessonId?: string | null;
  videoTitle: string;
  canSubmit: boolean;
  onNextVideo?: () => void;
  hasNextVideo?: boolean;
};

export function VideoQuizSection({
  videoId,
  lessonId,
  videoTitle,
  canSubmit,
  onNextVideo,
  hasNextVideo = false,
}: VideoQuizSectionProps) {
  const [questions, setQuestions] = React.useState<StudentQuestion[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [selectedAnswers, setSelectedAnswers] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<QuizSubmitResponse | null>(null);
  const [reviewIndex, setReviewIndex] = React.useState(0);

  const questionsEndpoint = videoId
    ? `/api/videos/${encodeURIComponent(videoId)}/questions`
    : lessonId
      ? `/api/lessons/${encodeURIComponent(lessonId)}/questions`
      : null;

  React.useEffect(() => {
    if (!questionsEndpoint) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    setResult(null);
    setCurrentIndex(0);
    setReviewIndex(0);
    setSelectedAnswers({});

    fetch(questionsEndpoint, {
      credentials: "same-origin",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("load_failed");
        const data = (await res.json()) as { ok?: boolean; questions?: StudentQuestion[] };
        if (!active) return;
        setQuestions(Array.isArray(data.questions) ? data.questions : []);
      })
      .catch(() => {
        if (!active) return;
        setError("Impossible de charger les questions pour cette vidéo.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [questionsEndpoint]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-border/70 bg-surface p-8 text-small text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        <span>Chargement des questions…</span>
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

  const handleSelectOption = (questionId: string, optionId: string) => {
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  };

  const handleNextOrSubmit = async () => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion || !selectedAnswers[currentQuestion.id]) return;

    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      return;
    }

    const submitEndpoint = videoId
      ? `/api/videos/${encodeURIComponent(videoId)}/quiz/submit`
      : lessonId
        ? `/api/lessons/${encodeURIComponent(lessonId)}/quiz/submit`
        : null;

    if (!submitEndpoint || !canSubmit || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(submitEndpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: selectedAnswers }),
      });
      const payload = (await response.json()) as QuizSubmitResponse | { ok: false; error: string };
      if (!response.ok || !payload.ok) {
        setError(
          payload && !payload.ok && payload.error === "unauthorized"
            ? "Connectez-vous en tant qu'étudiant pour enregistrer votre score."
            : "Une erreur est survenue lors de la validation du quiz.",
        );
        return;
      }
      setResult(payload);
      setReviewIndex(0);
    } catch {
      setError("Une erreur est survenue lors de la validation du quiz.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = () => {
    setResult(null);
    setCurrentIndex(0);
    setReviewIndex(0);
    setSelectedAnswers({});
    setError(null);
  };

  if (result) {
    const reviewed = result.answers[reviewIndex];
    return (
      <section
        aria-label="Résultat du quiz"
        className="flex flex-col gap-6 rounded-2xl border border-border/70 bg-surface p-6 sm:p-8 shadow-xs"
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
            {result.passed ? "Félicitations !" : "Continuez vos efforts"}
          </h2>
          <p className="text-body text-muted-foreground">
            Score : <span className="font-semibold text-foreground">{result.score}</span> /{" "}
            {result.totalQuestions} ({result.percent}%)
          </p>
        </div>

        {reviewed ? (
          <div className="flex flex-col gap-4 rounded-xl border border-border/70 bg-background p-5">
            <div className="flex items-center justify-between gap-2 text-caption text-muted-foreground">
              <span>
                Question {reviewIndex + 1} sur {result.answers.length}
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 font-semibold",
                  reviewed.isCorrect ? "text-success" : "text-destructive",
                )}
              >
                {reviewed.isCorrect ? (
                  <>
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    Correct
                  </>
                ) : (
                  <>
                    <XCircle className="size-4" aria-hidden="true" />
                    Incorrect
                  </>
                )}
              </span>
            </div>

            <p className="text-body font-semibold text-foreground">{reviewed.questionText}</p>

            <div className="flex flex-col gap-2 text-small">
              <div
                className={cn(
                  "rounded-lg border px-4 py-3",
                  reviewed.isCorrect
                    ? "border-success/40 bg-success-soft text-foreground"
                    : "border-destructive/40 bg-destructive-soft text-foreground",
                )}
              >
                <span className="text-caption font-medium text-muted-foreground">
                  Votre réponse :
                </span>{" "}
                {reviewed.selectedAnswerText}
              </div>

              {!reviewed.isCorrect ? (
                <div className="rounded-lg border border-success/40 bg-success-soft/60 px-4 py-3 text-foreground">
                  <span className="text-caption font-medium text-muted-foreground">
                    Bonne réponse :
                  </span>{" "}
                  {reviewed.correctAnswerText}
                </div>
              ) : null}
            </div>

            {!reviewed.isCorrect && reviewed.correctionVideoUrl ? (
              <div className="mt-2 flex flex-col gap-2">
                <p className="flex items-center gap-1.5 text-caption font-semibold text-primary">
                  <PlayCircle className="size-4" aria-hidden="true" />
                  <span>Vidéo de correction</span>
                </p>
                <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
                  {reviewed.correctionVideoUrl.includes("drive.google.com") ? (
                    <iframe
                      src={reviewed.correctionVideoUrl}
                      title="Vidéo de correction"
                      allow="autoplay; fullscreen; picture-in-picture"
                      allowFullScreen
                      className="size-full border-0"
                    />
                  ) : (
                    <video
                      controls
                      playsInline
                      preload="metadata"
                      src={reviewed.correctionVideoUrl}
                      className="size-full object-contain"
                    />
                  )}
                </div>
              </div>
            ) : !reviewed.isCorrect && reviewed.explanation ? (
              <div className="rounded-lg border border-border bg-surface p-4 text-small text-muted-foreground">
                <p className="font-semibold text-foreground mb-1">Explication</p>
                <p>{reviewed.explanation}</p>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={reviewIndex === 0}
                onClick={() => setReviewIndex((i) => Math.max(0, i - 1))}
              >
                Précédente
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={reviewIndex >= result.answers.length - 1}
                onClick={() => setReviewIndex((i) => Math.min(result.answers.length - 1, i + 1))}
              >
                Suivante
              </Button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Button type="button" variant="outline" onClick={handleRetry}>
            <RotateCcw className="size-4" aria-hidden="true" />
            <span>Réessayer le quiz</span>
          </Button>
          {hasNextVideo && onNextVideo ? (
            <Button type="button" onClick={onNextVideo}>
              <span>Vidéo suivante</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  const question = questions[currentIndex];
  const selectedId = selectedAnswers[question.id] ?? "";
  const progressValue = Math.round(((currentIndex + 1) / questions.length) * 100);
  const isLast = currentIndex === questions.length - 1;

  return (
    <section
      aria-label={`Quiz : ${videoTitle}`}
      className="flex min-w-0 flex-col gap-5 overflow-hidden rounded-2xl border border-border/70 bg-surface p-4 shadow-xs sm:gap-6 sm:p-8"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-h3 font-semibold text-foreground">Quiz de validation</h2>
          <span className="text-caption font-semibold text-muted-foreground">
            Question {currentIndex + 1} / {questions.length}
          </span>
        </div>
        <Progress value={progressValue} aria-label="Progression du quiz" className="h-1.5" />
      </div>

      <p className="text-body-lg font-medium text-foreground leading-relaxed">
        {question.questionText}
      </p>

      <div className="flex flex-col gap-3" role="radiogroup" aria-label={question.questionText}>
        {question.answers.map((answer, idx) => {
          const isSelected = selectedId === answer.id;
          const letter = String.fromCharCode(65 + idx);
          return (
            <button
              key={answer.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => handleSelectOption(question.id, answer.id)}
              className={cn(
                "flex w-full items-center gap-4 rounded-xl border px-4 py-3.5 text-start transition-all duration-150 cursor-pointer",
                isSelected
                  ? "border-primary bg-primary/5 ring-1 ring-primary/20 text-foreground"
                  : "border-border bg-background hover:border-border/80 hover:bg-muted/40 text-foreground",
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
          disabled={currentIndex === 0 || submitting}
          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          className="w-full justify-center sm:w-auto"
        >
          Précédente
        </Button>

        <Button
          type="button"
          disabled={!selectedId || submitting || (isLast && !canSubmit)}
          onClick={() => void handleNextOrSubmit()}
          className="w-full justify-center sm:w-auto"
        >
          {submitting ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              <span>Validation…</span>
            </>
          ) : isLast ? (
            <>
              <span className="truncate">Terminer et voir le score</span>
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            </>
          ) : (
            <>
              <span>Continuer</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </>
          )}
        </Button>
      </div>
    </section>
  );
}
