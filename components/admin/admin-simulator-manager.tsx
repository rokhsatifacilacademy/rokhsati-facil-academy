"use client";

import * as React from "react";
import {
  Check,
  CircleAlert,
  Eye,
  GraduationCap,
  Info,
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
  createSimulationAction,
  deleteSimulationAction,
  getSimulationPreviewAction,
  setSimulationQuestionsAction,
  setSimulationStateAction,
  updateSimulationAction,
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
import type { AdminSimulation, AdminSimulationAttempt } from "@/lib/data/simulations";
import { formatDateTime, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

type QuestionOption = {
  id: string;
  prompt: string;
  category: string;
  difficulty: "easy" | "medium" | "hard";
  isPublished: boolean;
};

type SimulationFormState = {
  title: string;
  description: string;
  questionCount: string;
  durationMinutes: string;
  passingScore: string;
  isPublished: boolean;
  isAvailable: boolean;
};

const EMPTY_FORM: SimulationFormState = {
  title: "",
  description: "",
  questionCount: "30",
  durationMinutes: "30",
  passingScore: "70",
  isPublished: false,
  isAvailable: true,
};

type SimulationPreview = Awaited<ReturnType<typeof getSimulationPreviewAction>>;

type SimulatorManagerProps = {
  locale: string;
  simulations: AdminSimulation[];
  questions: QuestionOption[];
  attempts: AdminSimulationAttempt[];
};

function actionErrorKey(code: string) {
  if (code === "unauthorized") return "errors.unauthorized";
  if (code === "notFound") return "errors.notFound";
  if (code === "validation") return "errors.validation";
  return "errors.unexpected";
}

function AdminSimulatorManager({
  locale,
  simulations,
  questions,
  attempts,
}: SimulatorManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();

  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AdminSimulation | null>(null);
  const [form, setForm] = React.useState<SimulationFormState>(EMPTY_FORM);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [pending, setPending] = React.useState<{ id: string; action: "publish" | "availability" } | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = React.useState<AdminSimulation | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const [questionsTarget, setQuestionsTarget] = React.useState<AdminSimulation | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [questionQuery, setQuestionQuery] = React.useState("");
  const [savingQuestions, setSavingQuestions] = React.useState(false);
  const [questionError, setQuestionError] = React.useState<string | null>(null);

  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [preview, setPreview] = React.useState<SimulationPreview | null>(null);

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return simulations.filter((simulation) => {
      if (statusFilter === "published" && !simulation.isPublished) return false;
      if (statusFilter === "draft" && simulation.isPublished) return false;
      if (statusFilter === "available" && !simulation.isAvailable) return false;
      if (statusFilter === "unavailable" && simulation.isAvailable) return false;
      if (!needle) return true;
      return [simulation.title, simulation.description].some((value) =>
        value.toLowerCase().includes(needle),
      );
    });
  }, [simulations, query, statusFilter]);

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

  const openEdit = (simulation: AdminSimulation) => {
    setEditing(simulation);
    setForm({
      title: simulation.title,
      description: simulation.description,
      questionCount: String(simulation.questionCount),
      durationMinutes: String(simulation.durationMinutes),
      passingScore: String(simulation.passingScore),
      isPublished: simulation.isPublished,
      isAvailable: simulation.isAvailable,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const submitForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const title = form.title.trim();
    const questionCount = Number(form.questionCount);
    const durationMinutes = Number(form.durationMinutes);
    const passingScore = Number(form.passingScore);

    if (
      title.length < 2 ||
      title.length > 160 ||
      form.description.trim().length > 5000 ||
      !Number.isInteger(questionCount) ||
      questionCount < 1 ||
      questionCount > 200 ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 1 ||
      durationMinutes > 300 ||
      !Number.isInteger(passingScore) ||
      passingScore < 0 ||
      passingScore > 100
    ) {
      setFormError(t("simulator.errors.validation"));
      return;
    }

    const payload = {
      title,
      description: form.description.trim(),
      questionCount,
      durationMinutes,
      passingScore,
      isPublished: form.isPublished,
      isAvailable: form.isAvailable,
    };

    setSaving(true);
    void (async () => {
      try {
        const result = editing
          ? await updateSimulationAction(editing.id, payload)
          : await createSimulationAction(payload);
        if (!result.ok) {
          setFormError(t(actionErrorKey(result.error) as never));
          return;
        }
        toast.success(t(editing ? "simulator.form.saved" : "simulator.form.created"));
        setFormOpen(false);
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setFormError(t("simulator.errors.unexpected"));
      } finally {
        setSaving(false);
      }
    })();
  };

  const togglePublished = async (simulation: AdminSimulation) => {
    if (pending) return;
    setPending({ id: simulation.id, action: "publish" });
    try {
      const result = await setSimulationStateAction(simulation.id, {
        isPublished: !simulation.isPublished,
      });
      if (!result.ok) {
        if (result.error === "validation") {
          toast.error(t("simulator.publishRequiresQuestion"));
        } else {
          toast.error(t(actionErrorKey(result.error) as never));
        }
        return;
      }
      toast.success(
        t(simulation.isPublished ? "simulator.unpublishSuccess" : "simulator.publishSuccess"),
      );
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("simulator.errors.unexpected"));
    } finally {
      setPending(null);
    }
  };

  const toggleAvailable = async (simulation: AdminSimulation) => {
    if (pending) return;
    setPending({ id: simulation.id, action: "availability" });
    try {
      const result = await setSimulationStateAction(simulation.id, {
        isAvailable: !simulation.isAvailable,
      });
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(
        t(
          simulation.isAvailable
            ? "simulator.availabilityOffSuccess"
            : "simulator.availabilityOnSuccess",
        ),
      );
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("simulator.errors.unexpected"));
    } finally {
      setPending(null);
    }
  };

  const openQuestions = (simulation: AdminSimulation) => {
    setQuestionsTarget(simulation);
    setSelectedIds(simulation.questions.map((question) => question.id));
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
      const result = await setSimulationQuestionsAction(questionsTarget.id, selectedIds);
      if (!result.ok) {
        setQuestionError(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t("simulator.questionsDialog.saved", { count: result.count }));
      setQuestionsTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      setQuestionError(t("simulator.errors.unexpected"));
    } finally {
      setSavingQuestions(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteSimulationAction(deleteTarget.id);
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t("simulator.deleteSuccess"));
      setDeleteTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("simulator.errors.unexpected"));
    } finally {
      setDeleting(false);
    }
  };

  const openPreview = (simulation: AdminSimulation) => {
    setPreviewOpen(true);
    setPreview(null);
    setPreviewLoading(true);
    void (async () => {
      try {
        const result = await getSimulationPreviewAction(simulation.id);
        if (!result.ok) {
          toast.error(t(actionErrorKey(result.error) as never));
          setPreviewOpen(false);
          return;
        }
        setPreview(result);
      } catch (error) {
        unstable_rethrow(error);
        toast.error(t("simulator.errors.unexpected"));
        setPreviewOpen(false);
      } finally {
        setPreviewLoading(false);
      }
    })();
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6">
        <div
          role="note"
          className="flex items-start gap-3 rounded-lg border border-border bg-secondary/50 p-4 text-small text-foreground"
        >
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p>{t("simulator.disclaimer")}</p>
        </div>

        <div>
          <Button type="button" onClick={openCreate}>
            <Plus aria-hidden="true" />
            <span>{t("simulator.addButton")}</span>
          </Button>
        </div>

        <Card className="p-5">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-end">
            <div className="flex flex-col gap-2">
              <Label htmlFor="simulation-search">{t("simulator.searchLabel")}</Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="simulation-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("simulator.searchPlaceholder")}
                  className="ps-10"
                  maxLength={120}
                />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="simulation-status">{t("simulator.statusFilterLabel")}</Label>
              <select
                id="simulation-status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
              >
                <option value="">{t("simulator.allStatuses")}</option>
                <option value="published">{t("simulator.published")}</option>
                <option value="draft">{t("simulator.draft")}</option>
                <option value="available">{t("simulator.available")}</option>
                <option value="unavailable">{t("simulator.unavailable")}</option>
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
                {t("simulator.clearFilters")}
              </Button>
            ) : null}
          </div>
          <p className="mt-3 flex items-center gap-2 text-caption text-muted-foreground" role="status">
            <GraduationCap className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {hasFilters
                ? t("simulator.resultsFiltered", { count: filtered.length })
                : t("simulator.resultsCount", { count: filtered.length })}
            </span>
          </p>
        </Card>

        {simulations.length === 0 ? (
          <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
            <span
              aria-hidden="true"
              className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
            >
              <GraduationCap className="size-5" />
            </span>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("simulator.emptyTitle")}
            </h2>
            <p className="max-w-md text-small text-muted-foreground">
              {t("simulator.emptyBody")}
            </p>
            <Button type="button" onClick={openCreate}>
              <Plus aria-hidden="true" />
              <span>{t("simulator.addButton")}</span>
            </Button>
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-8 text-center">
            <CircleAlert className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-small text-muted-foreground">{t("simulator.emptyFiltered")}</p>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{t("simulator.columns.simulation")}</TableHead>
                  <TableHead scope="col">{t("simulator.columns.questions")}</TableHead>
                  <TableHead scope="col">{t("simulator.columns.duration")}</TableHead>
                  <TableHead scope="col">{t("simulator.columns.passingScore")}</TableHead>
                  <TableHead scope="col">{t("simulator.columns.status")}</TableHead>
                  <TableHead scope="col">{t("simulator.columns.availability")}</TableHead>
                  <TableHead scope="col" className="text-end">
                    {t("simulator.columns.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((simulation) => {
                  const isPublishBusy =
                    pending?.id === simulation.id && pending.action === "publish";
                  const isAvailabilityBusy =
                    pending?.id === simulation.id && pending.action === "availability";
                  const busy = pending?.id === simulation.id;
                  return (
                    <TableRow key={simulation.id}>
                      <TableCell className="align-top">
                        <p className="max-w-sm text-small font-semibold text-foreground">
                          {simulation.title}
                        </p>
                        {simulation.description ? (
                          <p className="mt-1 line-clamp-2 max-w-sm text-caption text-muted-foreground">
                            {simulation.description}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="align-top font-latin text-small text-foreground">
                        {simulation.assignedCount} / {simulation.questionCount}
                      </TableCell>
                      <TableCell className="align-top font-latin text-small text-foreground">
                        {t("simulator.minutes", { count: simulation.durationMinutes })}
                      </TableCell>
                      <TableCell className="align-top font-latin text-small text-foreground">
                        {simulation.passingScore}%
                      </TableCell>
                      <TableCell className="align-top">
                        <Badge variant={simulation.isPublished ? "default" : "outline"}>
                          {simulation.isPublished
                            ? t("simulator.published")
                            : t("simulator.draft")}
                        </Badge>
                      </TableCell>
                      <TableCell className="align-top">
                        <Badge variant={simulation.isAvailable ? "success" : "secondary"}>
                          {simulation.isAvailable
                            ? t("simulator.available")
                            : t("simulator.unavailable")}
                        </Badge>
                      </TableCell>
                      <TableCell className="align-top">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openEdit(simulation)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            <span>{t("common.edit")}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openQuestions(simulation)}
                          >
                            <ListChecks className="size-3.5" aria-hidden="true" />
                            <span>{t("simulator.manageQuestions")}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => openPreview(simulation)}
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                            <span>{t("simulator.preview")}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void togglePublished(simulation)}
                          >
                            {isPublishBusy ? (
                              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                            ) : simulation.isPublished ? (
                              <Undo2 className="size-3.5" aria-hidden="true" />
                            ) : (
                              <Send className="size-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {simulation.isPublished
                                ? t("simulator.unpublish")
                                : t("simulator.publish")}
                            </span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void toggleAvailable(simulation)}
                          >
                            {isAvailabilityBusy ? (
                              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                            ) : null}
                            <span>
                              {simulation.isAvailable
                                ? t("simulator.makeUnavailable")
                                : t("simulator.makeAvailable")}
                            </span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                            onClick={() => setDeleteTarget(simulation)}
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

      <section aria-labelledby="simulation-attempts-title" className="flex flex-col gap-4">
        <div>
          <h2 id="simulation-attempts-title" className="text-h2 font-semibold text-foreground">
            {t("simulator.attempts.title")}
          </h2>
          <p className="mt-1 text-body text-muted-foreground">
            {t("simulator.attempts.description")}
          </p>
        </div>
        {attempts.length === 0 ? (
          <Card className="flex items-center gap-3 p-6 text-small text-muted-foreground">
            <GraduationCap className="size-4 shrink-0" aria-hidden="true" />
            <span>{t("simulator.attempts.empty")}</span>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{t("simulator.attempts.columns.student")}</TableHead>
                  <TableHead scope="col">{t("simulator.attempts.columns.simulation")}</TableHead>
                  <TableHead scope="col">{t("simulator.attempts.columns.score")}</TableHead>
                  <TableHead scope="col">{t("simulator.attempts.columns.mistakes")}</TableHead>
                  <TableHead scope="col">{t("simulator.attempts.columns.duration")}</TableHead>
                  <TableHead scope="col">{t("simulator.attempts.columns.result")}</TableHead>
                  <TableHead scope="col">{t("simulator.attempts.columns.date")}</TableHead>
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
                      {attempt.simulationTitle}
                    </TableCell>
                    <TableCell className="align-top font-latin text-small text-foreground">
                      {attempt.score}/{attempt.totalQuestions} ({attempt.percent}%)
                    </TableCell>
                    <TableCell className="align-top font-latin text-small text-foreground">
                      {attempt.mistakes}
                    </TableCell>
                    <TableCell className="align-top font-latin text-small text-foreground">
                      {attempt.durationSeconds
                        ? formatDuration(attempt.durationSeconds)
                        : "—"}
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={attempt.passed ? "success" : "destructive"}>
                        {attempt.passed
                          ? t("simulator.attempts.passed")
                          : t("simulator.attempts.failed")}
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
              {editing ? t("simulator.form.editTitle") : t("simulator.form.createTitle")}
            </DialogTitle>
            <DialogDescription>{t("simulator.form.description")}</DialogDescription>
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
              <Label htmlFor="simulation-title">{t("simulator.form.titleLabel")}</Label>
              <Input
                id="simulation-title"
                value={form.title}
                onChange={(event) =>
                  setForm((current) => ({ ...current, title: event.target.value }))
                }
                placeholder={t("simulator.form.titlePlaceholder")}
                maxLength={160}
                required
                disabled={saving}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="simulation-description">
                <span>{t("simulator.form.descriptionLabel")}</span>
                <span className="font-normal text-muted-foreground"> ({t("form.optional")})</span>
              </Label>
              <Textarea
                id="simulation-description"
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
                placeholder={t("simulator.form.descriptionPlaceholder")}
                maxLength={5000}
                rows={3}
                disabled={saving}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="simulation-count">{t("simulator.form.questionCountLabel")}</Label>
                <Input
                  id="simulation-count"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={200}
                  step={1}
                  value={form.questionCount}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, questionCount: event.target.value }))
                  }
                  disabled={saving}
                />
                <p className="text-caption text-muted-foreground">
                  {t("simulator.form.questionCountHint")}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="simulation-duration">{t("simulator.form.durationLabel")}</Label>
                <Input
                  id="simulation-duration"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={300}
                  step={1}
                  value={form.durationMinutes}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, durationMinutes: event.target.value }))
                  }
                  disabled={saving}
                />
                <p className="text-caption text-muted-foreground">
                  {t("simulator.form.durationHint")}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="simulation-passing">{t("simulator.form.passingScoreLabel")}</Label>
                <Input
                  id="simulation-passing"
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
                  {t("simulator.form.passingScoreHint")}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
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
                    {t("simulator.form.publishedLabel")}
                  </span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">
                    {t("simulator.form.publishedHint")}
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-background p-3.5">
                <input
                  type="checkbox"
                  checked={form.isAvailable}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, isAvailable: event.target.checked }))
                  }
                  disabled={saving}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block text-small font-semibold text-foreground">
                    {t("simulator.form.availableLabel")}
                  </span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">
                    {t("simulator.form.availableHint")}
                  </span>
                </span>
              </label>
            </div>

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
            <DialogTitle>{t("simulator.questionsDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("simulator.questionsDialog.description", {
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
                placeholder={t("simulator.questionsDialog.searchPlaceholder")}
                className="ps-10"
                maxLength={120}
                disabled={savingQuestions}
                aria-label={t("simulator.questionsDialog.searchPlaceholder")}
              />
            </div>
            <p className="text-caption text-muted-foreground" role="status">
              {t("simulator.questionsDialog.selectedCount", { count: selectedIds.length })}
            </p>
            {questions.length === 0 ? (
              <p className="rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
                {t("simulator.questionsDialog.empty")}
              </p>
            ) : filteredQuestions.length === 0 ? (
              <p className="rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
                {t("simulator.emptyFiltered")}
              </p>
            ) : (
              <ul className="max-h-80 overflow-y-auto rounded-lg border border-border bg-background p-1.5">
                {filteredQuestions.map((question) => {
                  const checked = selectedIds.includes(question.id);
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
                              <Badge variant="warning">{t("simulator.draft")}</Badge>
                            ) : null}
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
            <DialogTitle>{t("simulator.previewDialog.title")}</DialogTitle>
            <DialogDescription>{t("simulator.previewDialog.description")}</DialogDescription>
          </DialogHeader>
          {previewLoading ? (
            <div className="flex items-center justify-center gap-2 p-8 text-small text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              <span>{t("simulator.previewDialog.loading")}</span>
            </div>
          ) : preview && preview.ok ? (
            <div className="flex flex-col gap-4">
              <div className="rounded-lg border border-border bg-background p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-h3 font-semibold text-foreground">
                    {preview.simulation.title}
                  </h3>
                  <Badge variant="secondary">{t("simulator.previewDialog.practiceBadge")}</Badge>
                  <Badge variant={preview.simulation.isPublished ? "default" : "outline"}>
                    {preview.simulation.isPublished
                      ? t("simulator.published")
                      : t("simulator.draft")}
                  </Badge>
                  <Badge variant={preview.simulation.isAvailable ? "success" : "secondary"}>
                    {preview.simulation.isAvailable
                      ? t("simulator.available")
                      : t("simulator.unavailable")}
                  </Badge>
                </div>
                {preview.simulation.description ? (
                  <p className="mt-2 text-small text-muted-foreground">
                    {preview.simulation.description}
                  </p>
                ) : null}
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-caption text-muted-foreground">
                  <div className="flex gap-1">
                    <dt>{t("simulator.columns.passingScore")}:</dt>
                    <dd className="font-latin font-semibold text-foreground">
                      {preview.simulation.passingScore}%
                    </dd>
                  </div>
                  <div className="flex gap-1">
                    <dt>{t("simulator.columns.duration")}:</dt>
                    <dd className="font-latin font-semibold text-foreground">
                      {t("simulator.minutes", { count: preview.simulation.durationMinutes })}
                    </dd>
                  </div>
                  <div className="flex gap-1">
                    <dt>{t("simulator.previewDialog.questionsLabel")}:</dt>
                    <dd className="font-latin font-semibold text-foreground">
                      {preview.questions.length}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 rounded-md border border-border bg-surface px-3 py-2 text-caption text-muted-foreground">
                  {t("simulator.disclaimer")}
                </p>
                {!preview.simulation.isPublished ? (
                  <p className="mt-2 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-caption text-warning">
                    {t("simulator.previewDialog.draftNotice")}
                  </p>
                ) : null}
              </div>
              {preview.questions.length === 0 ? (
                <p className="rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
                  {t("simulator.previewDialog.empty")}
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
                        <Badge
                          variant={question.questionType === "multiple" ? "secondary" : "outline"}
                        >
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
                                {t("simulator.previewDialog.correct")}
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
                                {t("simulator.previewDialog.explanationDarija")}:{" "}
                              </span>
                              <span className="text-muted-foreground" dir="auto">
                                {question.explanationDarija}
                              </span>
                            </p>
                          ) : null}
                          {question.explanationSpanish ? (
                            <p>
                              <span className="font-semibold text-foreground">
                                {t("simulator.previewDialog.explanationSpanish")}:{" "}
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
            <AlertDialogTitle>{t("simulator.deleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("simulator.deleteConfirmDescription")}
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

export { AdminSimulatorManager };
