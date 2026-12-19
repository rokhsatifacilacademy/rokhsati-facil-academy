"use client";

import * as React from "react";
import {
  Check,
  CircleAlert,
  ClipboardList,
  Eye,
  ListChecks,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  Undo2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import {
  createQuizAction,
  deleteQuizAction,
  getQuizPreviewAction,
  setQuizPublishedAction,
  setQuizQuestionsAction,
  updateQuizAction,
} from "@/app/actions/admin-content";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import type { AdminQuiz, AdminQuizAttempt } from "@/lib/data/quizzes";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type LessonOption = { id: string; title: string; courseTitle: string };
type QuestionOption = {
  id: string;
  prompt: string;
  category: string;
  difficulty: "easy" | "medium" | "hard";
  isPublished: boolean;
};

type QuizFormState = {
  title: string;
  description: string;
  lessonId: string;
  passingScore: string;
  questionCount: string;
  timeLimitMinutes: string;
  isPublished: boolean;
};

const EMPTY_FORM: QuizFormState = {
  title: "",
  description: "",
  lessonId: "",
  passingScore: "70",
  questionCount: "10",
  timeLimitMinutes: "15",
  isPublished: false,
};

type QuizPreview = Awaited<ReturnType<typeof getQuizPreviewAction>>;

type QuizzesManagerProps = {
  locale: string;
  quizzes: AdminQuiz[];
  questions: QuestionOption[];
  lessons: LessonOption[];
  attempts: AdminQuizAttempt[];
};

function actionErrorKey(code: string) {
  if (code === "unauthorized") return "errors.unauthorized";
  if (code === "notFound") return "errors.notFound";
  if (code === "validation") return "errors.validation";
  return "errors.unexpected";
}

function AdminQuizzesManager({
  locale,
  quizzes,
  questions,
  lessons,
  attempts,
}: QuizzesManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();

  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AdminQuiz | null>(null);
  const [form, setForm] = React.useState<QuizFormState>(EMPTY_FORM);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<AdminQuiz | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const [questionsTarget, setQuestionsTarget] = React.useState<AdminQuiz | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [questionQuery, setQuestionQuery] = React.useState("");
  const [savingQuestions, setSavingQuestions] = React.useState(false);
  const [questionError, setQuestionError] = React.useState<string | null>(null);

  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [preview, setPreview] = React.useState<QuizPreview | null>(null);

  const lessonTitleById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const lesson of lessons) map.set(lesson.id, `${lesson.courseTitle} · ${lesson.title}`);
    return map;
  }, [lessons]);

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return quizzes.filter((quiz) => {
      if (statusFilter === "published" && !quiz.isPublished) return false;
      if (statusFilter === "draft" && quiz.isPublished) return false;
      if (!needle) return true;
      return [quiz.title, quiz.description, quiz.lessonTitle ?? ""].some((value) =>
        value.toLowerCase().includes(needle),
      );
    });
  }, [quizzes, query, statusFilter]);

  const hasFilters = Boolean(query.trim() || statusFilter);

  const filteredQuestions = React.useMemo(() => {
    const needle = questionQuery.trim().toLowerCase();
    if (!needle) return questions;
    return questions.filter((question) =>
      `${question.prompt} ${question.category}`.toLowerCase().includes(needle),
    );
  }, [questions, questionQuery]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (quiz: AdminQuiz) => {
    setEditing(quiz);
    setForm({
      title: quiz.title,
      description: quiz.description,
      lessonId: quiz.lessonId ?? "",
      passingScore: String(quiz.passingScore),
      questionCount: String(quiz.questionCount),
      timeLimitMinutes: String(quiz.timeLimitMinutes),
      isPublished: quiz.isPublished,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const submitForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const title = form.title.trim();
    const passingScore = Number(form.passingScore);
    const questionCount = Number(form.questionCount);
    const timeLimitMinutes = Number(form.timeLimitMinutes);

    if (
      title.length < 2 ||
      title.length > 160 ||
      form.description.trim().length > 5000 ||
      !Number.isInteger(passingScore) ||
      passingScore < 0 ||
      passingScore > 100 ||
      !Number.isInteger(questionCount) ||
      questionCount < 0 ||
      questionCount > 500 ||
      !Number.isInteger(timeLimitMinutes) ||
      timeLimitMinutes < 0 ||
      timeLimitMinutes > 600
    ) {
      setFormError(t("quizzes.errors.validation"));
      return;
    }

    const payload = {
      title,
      description: form.description.trim(),
      lessonId: form.lessonId || null,
      passingScore,
      questionCount,
      timeLimitMinutes,
      isPublished: form.isPublished,
    };

    setSaving(true);
    void (async () => {
      try {
        const result = editing
          ? await updateQuizAction(editing.id, payload)
          : await createQuizAction(payload);
        if (!result.ok) {
          setFormError(t(actionErrorKey(result.error) as never));
          return;
        }
        toast.success(t(editing ? "quizzes.form.saved" : "quizzes.form.created"));
        setFormOpen(false);
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setFormError(t("quizzes.errors.unexpected"));
      } finally {
        setSaving(false);
      }
    })();
  };

  const togglePublished = async (quiz: AdminQuiz) => {
    if (pendingId) return;
    setPendingId(quiz.id);
    try {
      const result = await setQuizPublishedAction(quiz.id, !quiz.isPublished);
      if (!result.ok) {
        if (result.error === "validation") {
          toast.error(t("quizzes.publishRequiresQuestion"));
        } else {
          toast.error(t(actionErrorKey(result.error) as never));
        }
        return;
      }
      toast.success(
        t(quiz.isPublished ? "quizzes.unpublishSuccess" : "quizzes.publishSuccess"),
      );
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("quizzes.errors.unexpected"));
    } finally {
      setPendingId(null);
    }
  };

  const openQuestions = (quiz: AdminQuiz) => {
    setQuestionsTarget(quiz);
    setSelectedIds(quiz.questions.map((question) => question.id));
    setQuestionQuery("");
    setQuestionError(null);
  };

  const toggleQuestion = (questionId: string) => {
    setSelectedIds((current) =>
      current.includes(questionId)
        ? current.filter((id) => id !== questionId)
        : [...current, questionId],
    );
  };

  const saveQuestions = async () => {
    if (!questionsTarget || savingQuestions) return;
    setSavingQuestions(true);
    setQuestionError(null);
    try {
      const result = await setQuizQuestionsAction(questionsTarget.id, selectedIds);
      if (!result.ok) {
        setQuestionError(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t("quizzes.questionsDialog.saved", { count: result.count }));
      setQuestionsTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      setQuestionError(t("quizzes.errors.unexpected"));
    } finally {
      setSavingQuestions(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteQuizAction(deleteTarget.id);
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t("quizzes.deleteSuccess"));
      setDeleteTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("quizzes.errors.unexpected"));
    } finally {
      setDeleting(false);
    }
  };

  const openPreview = (quiz: AdminQuiz) => {
    setPreviewOpen(true);
    setPreview(null);
    setPreviewLoading(true);
    void (async () => {
      try {
        const result = await getQuizPreviewAction(quiz.id);
        if (!result.ok) {
          toast.error(t(actionErrorKey(result.error) as never));
          setPreviewOpen(false);
          return;
        }
        setPreview(result);
      } catch (error) {
        unstable_rethrow(error);
        toast.error(t("quizzes.errors.unexpected"));
        setPreviewOpen(false);
      } finally {
        setPreviewLoading(false);
      }
    })();
  };

  const questionsById = React.useMemo(() => {
    const map = new Map<string, QuestionOption>();
    for (const question of questions) map.set(question.id, question);
    return map;
  }, [questions]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6">
        <div>
          <Button type="button" onClick={openCreate}>
            <Plus aria-hidden="true" />
            <span>{t("quizzes.addButton")}</span>
          </Button>
        </div>

        <Card className="p-5">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-end">
            <div className="flex flex-col gap-2">
              <Label htmlFor="quiz-search">{t("quizzes.searchLabel")}</Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="quiz-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("quizzes.searchPlaceholder")}
                  className="ps-10"
                  maxLength={120}
                />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="quiz-status">{t("quizzes.statusFilterLabel")}</Label>
              <select
                id="quiz-status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
              >
                <option value="">{t("quizzes.allStatuses")}</option>
                <option value="published">{t("quizzes.published")}</option>
                <option value="draft">{t("quizzes.draft")}</option>
              </select>
            </div>
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("");
                }}
              >
                {t("quizzes.clearFilters")}
              </Button>
            ) : null}
          </div>
          <p className="mt-3 flex items-center gap-2 text-caption text-muted-foreground" role="status">
            <ClipboardList className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {hasFilters
                ? t("quizzes.resultsFiltered", { count: filtered.length })
                : t("quizzes.resultsCount", { count: filtered.length })}
            </span>
          </p>
        </Card>

        {quizzes.length === 0 ? (
          <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
            <span
              aria-hidden="true"
              className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
            >
              <ClipboardList className="size-5" />
            </span>
            <h2 className="text-h3 font-semibold text-foreground">{t("quizzes.emptyTitle")}</h2>
            <p className="max-w-md text-small text-muted-foreground">{t("quizzes.emptyBody")}</p>
            <Button type="button" onClick={openCreate}>
              <Plus aria-hidden="true" />
              <span>{t("quizzes.addButton")}</span>
            </Button>
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-8 text-center">
            <CircleAlert className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-small text-muted-foreground">{t("quizzes.emptyFiltered")}</p>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{t("quizzes.columns.quiz")}</TableHead>
                  <TableHead scope="col">{t("quizzes.columns.lesson")}</TableHead>
                  <TableHead scope="col">{t("quizzes.columns.questions")}</TableHead>
                  <TableHead scope="col">{t("quizzes.columns.passingScore")}</TableHead>
                  <TableHead scope="col">{t("quizzes.columns.timeLimit")}</TableHead>
                  <TableHead scope="col">{t("quizzes.columns.status")}</TableHead>
                  <TableHead scope="col" className="text-end">
                    {t("quizzes.columns.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((quiz) => {
                  const busy = pendingId === quiz.id;
                  return (
                    <TableRow key={quiz.id}>
                      <TableCell className="align-top">
                        <p className="max-w-sm text-small font-semibold text-foreground">
                          {quiz.title}
                        </p>
                        {quiz.description ? (
                          <p className="mt-1 line-clamp-2 max-w-sm text-caption text-muted-foreground">
                            {quiz.description}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="align-top text-small text-foreground">
                        {quiz.lessonId ? (
                          <span className="line-clamp-2 max-w-48">
                            {lessonTitleById.get(quiz.lessonId) ??
                              quiz.lessonTitle ??
                              quiz.lessonId}
                          </span>
                        ) : (
                          <span className="text-caption text-muted-foreground">
                            {t("quizzes.noLesson")}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="align-top font-latin text-small text-foreground">
                        {quiz.assignedCount} / {quiz.questionCount}
                      </TableCell>
                      <TableCell className="align-top font-latin text-small text-foreground">
                        {quiz.passingScore}%
                      </TableCell>
                      <TableCell className="align-top font-latin text-small text-foreground">
                        {quiz.timeLimitMinutes > 0
                          ? t("quizzes.minutes", { count: quiz.timeLimitMinutes })
                          : t("quizzes.noTimeLimit")}
                      </TableCell>
                      <TableCell className="align-top">
                        <Badge variant={quiz.isPublished ? "default" : "outline"}>
                          {quiz.isPublished ? t("quizzes.published") : t("quizzes.draft")}
                        </Badge>
                      </TableCell>
                      <TableCell className="align-top">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openEdit(quiz)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            <span>{t("common.edit")}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openQuestions(quiz)}
                          >
                            <ListChecks className="size-3.5" aria-hidden="true" />
                            <span>{t("quizzes.manageQuestions")}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => openPreview(quiz)}
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                            <span>{t("quizzes.preview")}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void togglePublished(quiz)}
                          >
                            {busy ? (
                              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                            ) : quiz.isPublished ? (
                              <Undo2 className="size-3.5" aria-hidden="true" />
                            ) : (
                              <Send className="size-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {quiz.isPublished
                                ? t("quizzes.unpublish")
                                : t("quizzes.publish")}
                            </span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                            onClick={() => setDeleteTarget(quiz)}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            <span>{t("common.delete")}</span>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>

      <section aria-labelledby="quiz-attempts-title" className="flex flex-col gap-4">
        <div>
          <h2 id="quiz-attempts-title" className="text-h2 font-semibold text-foreground">
            {t("quizzes.attempts.title")}
          </h2>
          <p className="mt-1 text-body text-muted-foreground">{t("quizzes.attempts.description")}</p>
        </div>
        {attempts.length === 0 ? (
          <Card className="flex items-center gap-3 p-6 text-small text-muted-foreground">
            <ClipboardList className="size-4 shrink-0" aria-hidden="true" />
            <span>{t("quizzes.attempts.empty")}</span>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{t("quizzes.attempts.columns.student")}</TableHead>
                  <TableHead scope="col">{t("quizzes.attempts.columns.quiz")}</TableHead>
                  <TableHead scope="col">{t("quizzes.attempts.columns.score")}</TableHead>
                  <TableHead scope="col">{t("quizzes.attempts.columns.mistakes")}</TableHead>
                  <TableHead scope="col">{t("quizzes.attempts.columns.result")}</TableHead>
                  <TableHead scope="col">{t("quizzes.attempts.columns.date")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attempts.map((attempt) => (
                  <TableRow key={attempt.id}>
                    <TableCell className="align-top">
                      <Link
                        href={`/admin/results/${attempt.studentId}`}
                        className="text-small font-semibold text-primary underline-offset-4 hover:underline"
                      >
                        {attempt.studentName}
                      </Link>
                      <p className="text-caption text-muted-foreground" dir="ltr">
                        {attempt.studentEmail}
                      </p>
                    </TableCell>
                    <TableCell className="align-top text-small text-foreground">
                      {attempt.quizTitle}
                    </TableCell>
                    <TableCell className="align-top font-latin text-small text-foreground">
                      {attempt.score}/{attempt.totalQuestions} ({attempt.percent}%)
                    </TableCell>
                    <TableCell className="align-top font-latin text-small text-foreground">
                      {attempt.mistakes}
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={attempt.passed ? "success" : "destructive"}>
                        {attempt.passed
                          ? t("quizzes.attempts.passed")
                          : t("quizzes.attempts.failed")}
                      </Badge>
                    </TableCell>
                    <TableCell className="align-top text-caption whitespace-nowrap text-muted-foreground">
                      {formatDateTime(attempt.completedAt, locale)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </section>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!saving) setFormOpen(open);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? t("quizzes.form.editTitle") : t("quizzes.form.createTitle")}
            </DialogTitle>
            <DialogDescription>
              {editing ? t("quizzes.form.editDescription") : t("quizzes.form.createDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitForm} noValidate className="flex flex-col gap-4">
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-3.5 text-small text-destructive"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <p className="font-medium">{formError}</p>
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              <Label htmlFor="quiz-title">{t("quizzes.form.titleLabel")}</Label>
              <Input
                id="quiz-title"
                value={form.title}
                onChange={(event) =>
                  setForm((current) => ({ ...current, title: event.target.value }))
                }
                placeholder={t("quizzes.form.titlePlaceholder")}
                maxLength={160}
                required
                disabled={saving}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="quiz-description">
                <span>{t("quizzes.form.descriptionLabel")}</span>
                <span className="font-normal text-muted-foreground"> ({t("form.optional")})</span>
              </Label>
              <Textarea
                id="quiz-description"
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
                placeholder={t("quizzes.form.descriptionPlaceholder")}
                maxLength={5000}
                rows={3}
                disabled={saving}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="quiz-lesson">{t("quizzes.form.lessonLabel")}</Label>
              <select
                id="quiz-lesson"
                value={form.lessonId}
                onChange={(event) =>
                  setForm((current) => ({ ...current, lessonId: event.target.value }))
                }
                disabled={saving}
                className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
              >
                <option value="">{t("quizzes.form.lessonNone")}</option>
                {lessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>
                    {lesson.title} — {lesson.courseTitle}
                  </option>
                ))}
              </select>
              <p className="text-caption text-muted-foreground">{t("quizzes.form.lessonHint")}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="quiz-passing">{t("quizzes.form.passingScoreLabel")}</Label>
                <Input
                  id="quiz-passing"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  value={form.passingScore}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, passingScore: event.target.value }))
                  }
                  disabled={saving}
                />
                <p className="text-caption text-muted-foreground">
                  {t("quizzes.form.passingScoreHint")}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="quiz-count">{t("quizzes.form.questionCountLabel")}</Label>
                <Input
                  id="quiz-count"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={500}
                  step={1}
                  value={form.questionCount}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, questionCount: event.target.value }))
                  }
                  disabled={saving}
                />
                <p className="text-caption text-muted-foreground">
                  {t("quizzes.form.questionCountHint")}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="quiz-time">{t("quizzes.form.timeLimitLabel")}</Label>
                <Input
                  id="quiz-time"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={600}
                  step={1}
                  value={form.timeLimitMinutes}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, timeLimitMinutes: event.target.value }))
                  }
                  disabled={saving}
                />
                <p className="text-caption text-muted-foreground">
                  {t("quizzes.form.timeLimitHint")}
                </p>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-background p-3.5">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(event) =>
                  setForm((current) => ({ ...current, isPublished: event.target.checked }))
                }
                disabled={saving}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                <span className="block text-small font-semibold text-foreground">
                  {t("quizzes.form.publishedLabel")}
                </span>
                <span className="mt-0.5 block text-caption text-muted-foreground">
                  {t("quizzes.form.publishedHint")}
                </span>
              </span>
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : editing ? (
                  <Save aria-hidden="true" />
                ) : (
                  <Plus aria-hidden="true" />
                )}
                <span>
                  {saving ? t("common.saving") : editing ? t("common.save") : t("common.create")}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(questionsTarget)}
        onOpenChange={(open) => {
          if (!open && !savingQuestions) setQuestionsTarget(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("quizzes.questionsDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("quizzes.questionsDialog.description", {
                title: questionsTarget?.title ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            {questionError ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-3.5 text-small text-destructive"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <p className="font-medium">{questionError}</p>
              </div>
            ) : null}
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={questionQuery}
                onChange={(event) => setQuestionQuery(event.target.value)}
                placeholder={t("quizzes.questionsDialog.searchPlaceholder")}
                className="ps-10"
                maxLength={120}
                disabled={savingQuestions}
                aria-label={t("quizzes.questionsDialog.searchPlaceholder")}
              />
            </div>
            <p className="text-caption text-muted-foreground" role="status">
              {t("quizzes.questionsDialog.selectedCount", { count: selectedIds.length })}
            </p>
            {questions.length === 0 ? (
              <p className="rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
                {t("quizzes.questionsDialog.empty")}
              </p>
            ) : filteredQuestions.length === 0 ? (
              <p className="rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
                {t("quizzes.emptyFiltered")}
              </p>
            ) : (
              <ul className="max-h-80 overflow-y-auto rounded-lg border border-border bg-background p-1.5">
                {filteredQuestions.map((question) => {
                  const checked = selectedIds.includes(question.id);
                  const known = questionsById.get(question.id);
                  return (
                    <li key={question.id}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-md px-2.5 py-2 hover:bg-muted">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleQuestion(question.id)}
                          disabled={savingQuestions}
                          className="mt-0.5 size-4 accent-primary"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-small font-medium text-foreground">
                            {question.prompt}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-caption text-muted-foreground">
                            {question.category ? <span>{question.category}</span> : null}
                            {question.category ? <span aria-hidden="true">·</span> : null}
                            <span>{question.difficulty}</span>
                            {!question.isPublished ? (
                              <Badge variant="warning">{t("quizzes.draft")}</Badge>
                            ) : null}
                            {known ? null : (
                              <Badge variant="destructive">{t("quizzes.questionsDialog.unavailable")}</Badge>
                            )}
                          </span>
                        </span>
                        {checked ? (
                          <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                        ) : null}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setQuestionsTarget(null)}
              disabled={savingQuestions}
            >
              {t("common.cancel")}
            </Button>
            <Button type="button" onClick={() => void saveQuestions()} disabled={savingQuestions}>
              {savingQuestions ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save aria-hidden="true" />
              )}
              <span>{savingQuestions ? t("common.saving") : t("common.save")}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={previewOpen}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewOpen(false);
            setPreview(null);
          }
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("quizzes.previewDialog.title")}</DialogTitle>
            <DialogDescription>{t("quizzes.previewDialog.description")}</DialogDescription>
          </DialogHeader>
          {previewLoading ? (
            <div className="flex items-center justify-center gap-2 p-8 text-small text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              <span>{t("quizzes.previewDialog.loading")}</span>
            </div>
          ) : preview && preview.ok ? (
            <div className="flex flex-col gap-4">
              <div className="rounded-lg border border-border bg-background p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-h3 font-semibold text-foreground">{preview.quiz.title}</h3>
                  <Badge variant={preview.quiz.isPublished ? "default" : "outline"}>
                    {preview.quiz.isPublished ? t("quizzes.published") : t("quizzes.draft")}
                  </Badge>
                </div>
                {preview.quiz.description ? (
                  <p className="mt-2 text-small text-muted-foreground">{preview.quiz.description}</p>
                ) : null}
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-caption text-muted-foreground">
                  <div className="flex gap-1">
                    <dt>{t("quizzes.columns.passingScore")}:</dt>
                    <dd className="font-latin font-semibold text-foreground">
                      {preview.quiz.passingScore}%
                    </dd>
                  </div>
                  <div className="flex gap-1">
                    <dt>{t("quizzes.columns.timeLimit")}:</dt>
                    <dd className="font-latin font-semibold text-foreground">
                      {preview.quiz.timeLimitMinutes > 0
                        ? t("quizzes.minutes", { count: preview.quiz.timeLimitMinutes })
                        : t("quizzes.noTimeLimit")}
                    </dd>
                  </div>
                  <div className="flex gap-1">
                    <dt>{t("quizzes.previewDialog.questionsLabel")}:</dt>
                    <dd className="font-latin font-semibold text-foreground">
                      {preview.questions.length}
                    </dd>
                  </div>
                </dl>
                {!preview.quiz.isPublished ? (
                  <p className="mt-3 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-caption text-warning">
                    {t("quizzes.previewDialog.draftNotice")}
                  </p>
                ) : null}
              </div>
              {preview.questions.length === 0 ? (
                <p className="rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
                  {t("quizzes.previewDialog.empty")}
                </p>
              ) : (
                <ol className="flex max-h-[50vh] flex-col gap-3 overflow-y-auto pe-1">
                  {preview.questions.map((question, index) => (
                    <li
                      key={question.id}
                      className="rounded-lg border border-border bg-background p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
                        <span className="font-latin font-semibold text-foreground">
                          {index + 1}.
                        </span>
                        <Badge variant={question.questionType === "multiple" ? "secondary" : "outline"}>
                          {question.questionType === "multiple"
                            ? t("questions.types.multiple")
                            : t("questions.types.single")}
                        </Badge>
                        {question.category ? <span>{question.category}</span> : null}
                        <span>{question.difficulty}</span>
                      </div>
                      <p className="mt-2 text-small font-semibold text-foreground">
                        {question.prompt}
                      </p>
                      <ul className="mt-2 flex flex-col gap-1.5">
                        {question.options.map((option) => (
                          <li
                            key={option.id}
                            className={cn(
                              "flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-small",
                              option.isCorrect
                                ? "border-success/40 bg-success-soft text-success"
                                : "border-border bg-surface text-foreground",
                            )}
                          >
                            {option.isCorrect ? (
                              <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <span className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{option.text}</span>
                            {option.isCorrect ? (
                              <span className="ms-auto text-caption font-semibold">
                                {t("quizzes.previewDialog.correct")}
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                      {question.explanationDarija || question.explanationSpanish ? (
                        <div className="mt-3 grid gap-2 border-t border-border pt-3 text-caption">
                          {question.explanationDarija ? (
                            <p>
                              <span className="font-semibold text-foreground">
                                {t("quizzes.previewDialog.explanationDarija")}:{" "}
                              </span>
                              <span className="text-muted-foreground" dir="auto">
                                {question.explanationDarija}
                              </span>
                            </p>
                          ) : null}
                          {question.explanationSpanish ? (
                            <p>
                              <span className="font-semibold text-foreground">
                                {t("quizzes.previewDialog.explanationSpanish")}:{" "}
                              </span>
                              <span className="text-muted-foreground" dir="ltr">
                                {question.explanationSpanish}
                              </span>
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPreviewOpen(false)}>
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("quizzes.deleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("quizzes.deleteConfirmDescription")}
              {deleteTarget ? (
                <span className="mt-2 block font-semibold text-foreground">
                  {deleteTarget.title}
                </span>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              asChild
              className={cn(buttonVariants({ variant: "destructive" }))}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              <button type="button" disabled={deleting}>
                {deleting ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="size-4" aria-hidden="true" />
                )}
                <span>{deleting ? t("common.deleting") : t("common.delete")}</span>
              </button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export { AdminQuizzesManager };
