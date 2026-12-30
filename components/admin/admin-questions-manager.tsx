"use client";

import * as React from "react";
import {
  Check,
  CircleAlert,
  HelpCircle,
  ImageIcon,
  LoaderCircle,
  Pencil,
  Plus,
  Power,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import {
  bulkImportQuestionsAction,
  createQuestionAction,
  deleteQuestionAction,
  removeQuestionImageAction,
  toggleQuestionPublishedAction,
  updateQuestionAction,
  updateQuestionCorrectionVideoGdriveAction,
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
import { useRouter } from "@/i18n/navigation";
import type { AdminQuestion, QuestionDifficulty, QuestionType } from "@/lib/data/questions";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

type LessonOption = { id: string; title: string; courseTitle: string };

type OptionDraft = { text: string; isCorrect: boolean };

type FormState = {
  prompt: string;
  questionType: QuestionType;
  options: OptionDraft[];
  explanationDarija: string;
  explanationSpanish: string;
  category: string;
  difficulty: QuestionDifficulty;
  lessonId: string;
  isPublished: boolean;
  correctionVideoUrl: string;
};

const EMPTY_FORM: FormState = {
  prompt: "",
  questionType: "single",
  options: [
    { text: "", isCorrect: true },
    { text: "", isCorrect: false },
    { text: "", isCorrect: false },
    { text: "", isCorrect: false },
  ],
  explanationDarija: "",
  explanationSpanish: "",
  category: "",
  difficulty: "medium",
  lessonId: "",
  isPublished: false,
  correctionVideoUrl: "",
};

const DIFFICULTIES: QuestionDifficulty[] = ["easy", "medium", "hard"];

type QuestionsManagerProps = {
  locale: string;
  items: AdminQuestion[];
  categories: string[];
  lessons: LessonOption[];
};

function actionErrorKey(code: string) {
  if (code === "unauthorized") return "errors.unauthorized";
  if (code === "notFound") return "errors.notFound";
  if (code === "validation") return "errors.validation";
  return "errors.unexpected";
}

function AdminQuestionsManager({ locale, items, categories, lessons }: QuestionsManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();

  const [query, setQuery] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("");
  const [difficultyFilter, setDifficultyFilter] = React.useState("");
  const [lessonFilter, setLessonFilter] = React.useState("");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AdminQuestion | null>(null);
  const [form, setForm] = React.useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [imageUrl, setImageUrl] = React.useState<string | null>(null);
  const [imageUploading, setImageUploading] = React.useState(false);
  const [imageRemoving, setImageRemoving] = React.useState(false);
  const imageInputRef = React.useRef<HTMLInputElement>(null);

  const [correctionVideoUrl, setCorrectionVideoUrl] = React.useState<string | null>(null);
  const [correctionVideoSaving, setCorrectionVideoSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<AdminQuestion | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [togglingPublished, setTogglingPublished] = React.useState<Set<string>>(new Set());

  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [bulkText, setBulkText] = React.useState("");
  const [bulkError, setBulkError] = React.useState<string | null>(null);
  const [bulkResult, setBulkResult] = React.useState<{
    imported: number;
    skipped: number;
  } | null>(null);
  const [importing, setImporting] = React.useState(false);

  const lessonTitleById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const lesson of lessons) map.set(lesson.id, `${lesson.courseTitle} · ${lesson.title}`);
    return map;
  }, [lessons]);

  const categoryOptions = React.useMemo(() => {
    const set = new Set(categories);
    for (const item of items) if (item.category) set.add(item.category);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [categories, items]);

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (difficultyFilter && item.difficulty !== difficultyFilter) return false;
      if (lessonFilter && item.lessonId !== lessonFilter) return false;
      if (!needle) return true;
      return [item.prompt, item.category, item.explanationDarija, item.explanationSpanish].some(
        (value) => value.toLowerCase().includes(needle),
      );
    });
  }, [items, query, categoryFilter, difficultyFilter, lessonFilter]);

  const hasFilters = Boolean(query.trim() || categoryFilter || difficultyFilter || lessonFilter);

  const resetImageState = (url: string | null) => {
    setImageUrl(url);
    setImageUploading(false);
    setImageRemoving(false);
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    resetImageState(null);
    setFormOpen(true);
  };

  const openEdit = (item: AdminQuestion) => {
    setEditing(item);
    setForm({
      prompt: item.prompt,
      questionType: item.questionType,
      options:
        item.options.length >= 2
          ? item.options.map((option) => ({ text: option.text, isCorrect: option.isCorrect }))
          : EMPTY_FORM.options,
      explanationDarija: item.explanationDarija,
      explanationSpanish: item.explanationSpanish,
      category: item.category,
      difficulty: item.difficulty,
      lessonId: item.lessonId ?? "",
      isPublished: item.isPublished,
      correctionVideoUrl: item.correctionVideoUrl ?? "",
    });
    setFormError(null);
    resetImageState(item.imageUrl);
    setCorrectionVideoUrl(item.correctionVideoUrl ?? null);
    setFormOpen(true);
  };

  const handleFormOpenChange = (open: boolean) => {
    if (saving || imageUploading || imageRemoving) return;
    setFormOpen(open);
  };

  const setQuestionType = (nextType: QuestionType) => {
    setForm((current) => {
      if (nextType === "single") {
        let kept = false;
        const options = current.options.map((option) => {
          if (option.isCorrect && !kept) {
            kept = true;
            return option;
          }
          return { ...option, isCorrect: false };
        });
        if (!kept && options.length > 0) options[0] = { ...options[0], isCorrect: true };
        return { ...current, questionType: nextType, options };
      }
      return { ...current, questionType: nextType };
    });
  };

  const toggleCorrect = (index: number) => {
    setForm((current) => {
      if (current.questionType === "single") {
        return {
          ...current,
          options: current.options.map((option, optionIndex) => ({
            ...option,
            isCorrect: optionIndex === index ? !option.isCorrect : false,
          })),
        };
      }
      return {
        ...current,
        options: current.options.map((option, optionIndex) =>
          optionIndex === index ? { ...option, isCorrect: !option.isCorrect } : option,
        ),
      };
    });
  };

  const setOptionText = (index: number, text: string) => {
    setForm((current) => ({
      ...current,
      options: current.options.map((option, optionIndex) =>
        optionIndex === index ? { ...option, text } : option,
      ),
    }));
  };

  const addOption = () => {
    setForm((current) =>
      current.options.length >= 8
        ? current
        : { ...current, options: [...current.options, { text: "", isCorrect: false }] },
    );
  };

  const removeOption = (index: number) => {
    setForm((current) => {
      if (current.options.length <= 2) return current;
      const options = current.options.filter((_, optionIndex) => optionIndex !== index);
      if (!options.some((option) => option.isCorrect) && options.length > 0) {
        options[0] = { ...options[0], isCorrect: true };
      }
      return { ...current, options };
    });
  };

  const submitForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const prompt = form.prompt.trim();
    const options = form.options
      .map((option) => ({ text: option.text.trim(), isCorrect: option.isCorrect }))
      .filter((option) => option.text.length > 0);
    const correctCount = options.filter((option) => option.isCorrect).length;

    if (
      prompt.length < 2 ||
      options.length < 2 ||
      options.length > 8 ||
      (form.questionType === "single" && correctCount !== 1) ||
      (form.questionType === "multiple" && correctCount < 1)
    ) {
      setFormError(t("questions.errors.validation"));
      return;
    }

    const payload = {
      prompt,
      questionType: form.questionType,
      options,
      explanationDarija: form.explanationDarija.trim(),
      explanationSpanish: form.explanationSpanish.trim(),
      category: form.category.trim(),
      difficulty: form.difficulty,
      lessonId: form.lessonId || null,
      isPublished: form.isPublished,
    };
    const nextCorrectionVideoUrl = form.correctionVideoUrl.trim() || null;

    setSaving(true);
    void (async () => {
      try {
        const result = editing
          ? await updateQuestionAction(editing.id, payload)
          : await createQuestionAction(payload);
        if (!result.ok) {
          setFormError(t(actionErrorKey(result.error) as never));
          return;
        }

        // Save the Google Drive correction video URL only when it changed (or was set on create).
        const questionId = editing ? editing.id : (result as { id?: string }).id;
        const previousCorrectionVideoUrl = editing?.correctionVideoUrl ?? null;
        if (questionId && nextCorrectionVideoUrl !== previousCorrectionVideoUrl) {
          const cvResult = await updateQuestionCorrectionVideoGdriveAction(
            questionId,
            nextCorrectionVideoUrl,
          );
          if (!cvResult.ok) {
            setFormError(t(actionErrorKey(cvResult.error) as never));
            return;
          }
        }

        toast.success(t(editing ? "questions.form.saved" : "questions.form.created"));
        setFormOpen(false);
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setFormError(t("questions.errors.unexpected"));
      } finally {
        setSaving(false);
      }
    })();
  };

  const uploadImage = async (file: File | null | undefined) => {
    if (!file || !editing || imageUploading || imageRemoving) return;
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (!IMAGE_TYPES.includes(file.type)) {
      toast.error(t("questions.errors.imageUnsupported"));
      return;
    }
    if (file.size <= 0) {
      toast.error(t("questions.errors.imageUnsupported"));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(t("questions.errors.imageTooLarge"));
      return;
    }

    setImageUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch(`/api/admin/questions/${encodeURIComponent(editing.id)}/image`, {
        method: "POST",
        body,
      });
      const payload = (await response.json().catch(() => null)) as
        { ok: true; image: { path: string; url: string } } | { ok: false; error: string } | null;
      if (!payload || !payload.ok) {
        const code = payload && !payload.ok ? payload.error : "unexpected";
        if (code === "tooLarge") toast.error(t("questions.errors.imageTooLarge"));
        else if (code === "unauthorized" || code === "forbidden")
          toast.error(t("questions.errors.unauthorized"));
        else if (code === "empty" || code === "unsupportedType" || code === "invalidUpload")
          toast.error(t("questions.errors.imageUnsupported"));
        else toast.error(t("questions.errors.imageUploadFailed"));
        return;
      }
      setImageUrl(`${payload.image.url}?v=${Date.now()}`);
      toast.success(t("questions.image.uploadedSuccess"));
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("questions.errors.imageUploadFailed"));
    } finally {
      setImageUploading(false);
    }
  };

  const removeImage = async () => {
    if (!editing || imageUploading || imageRemoving) return;
    setImageRemoving(true);
    try {
      const result = await removeQuestionImageAction(editing.id);
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      setImageUrl(null);
      toast.success(t("questions.image.removedSuccess"));
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("questions.errors.unexpected"));
    } finally {
      setImageRemoving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteQuestionAction(deleteTarget.id);
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t("questions.deleteSuccess"));
      setDeleteTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("questions.errors.unexpected"));
    } finally {
      setDeleting(false);
    }
  };

  const togglePublished = async (item: AdminQuestion) => {
    if (togglingPublished.has(item.id)) return;
    setTogglingPublished((prev) => new Set([...prev, item.id]));
    try {
      const result = await toggleQuestionPublishedAction(item.id, !item.isPublished);
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t(`questions.status.${!item.isPublished ? "published" : "drafted"}`));
      router.refresh();
    } catch (error) {
      console.error("[video-quiz] Unexpected error saving correction video URL:", error);
      toast.error(t("questions.errors.unexpected"));
    } finally {
      setTogglingPublished((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleBulkOpenChange = (open: boolean) => {
    if (importing) return;
    if (!open) {
      setBulkError(null);
      setBulkResult(null);
      setBulkText("");
    }
    setBulkOpen(open);
  };

  const submitBulk = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (importing) return;
    setBulkError(null);
    setBulkResult(null);
    if (!bulkText.trim()) {
      setBulkError(t("questions.errors.validation"));
      return;
    }
    setImporting(true);
    void (async () => {
      try {
        const result = await bulkImportQuestionsAction(bulkText);
        if (!result.ok) {
          setBulkError(t(actionErrorKey(result.error) as never));
          return;
        }
        setBulkResult({ imported: result.imported, skipped: result.skipped });
        setBulkText("");
        toast.success(
          t("questions.bulk.imported", { imported: result.imported, skipped: result.skipped }),
        );
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setBulkError(t("questions.errors.unexpected"));
      } finally {
        setImporting(false);
      }
    })();
  };

  const difficultyLabel = (difficulty: QuestionDifficulty) =>
    t(
      difficulty === "easy"
        ? "questions.difficulties.easy"
        : difficulty === "hard"
          ? "questions.difficulties.hard"
          : "questions.difficulties.medium",
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={openCreate}>
          <Plus aria-hidden="true" />
          <span>{t("questions.addButton")}</span>
        </Button>
        <Button type="button" variant="outline" onClick={() => setBulkOpen(true)}>
          <Upload aria-hidden="true" />
          <span>{t("questions.bulkButton")}</span>
        </Button>
      </div>

      <Card className="p-5">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] lg:items-end">
          <div className="flex flex-col gap-2">
            <Label htmlFor="question-search">{t("questions.searchLabel")}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="question-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("questions.searchPlaceholder")}
                className="ps-10"
                maxLength={120}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="question-category">{t("questions.categoryFilterLabel")}</Label>
            <select
              id="question-category"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
            >
              <option value="">{t("questions.allCategories")}</option>
              {categoryOptions.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="question-difficulty">{t("questions.difficultyFilterLabel")}</Label>
            <select
              id="question-difficulty"
              value={difficultyFilter}
              onChange={(event) => setDifficultyFilter(event.target.value)}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
            >
              <option value="">{t("questions.allDifficulties")}</option>
              {DIFFICULTIES.map((difficulty) => (
                <option key={difficulty} value={difficulty}>
                  {difficultyLabel(difficulty)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="question-lesson">{t("questions.lessonFilterLabel")}</Label>
            <select
              id="question-lesson"
              value={lessonFilter}
              onChange={(event) => setLessonFilter(event.target.value)}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
            >
              <option value="">{t("questions.allLessons")}</option>
              {lessons.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>
                  {lesson.title} — {lesson.courseTitle}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-caption text-muted-foreground" role="status">
            <HelpCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {hasFilters
                ? t("questions.resultsFiltered", { count: filtered.length })
                : t("questions.resultsCount", { count: filtered.length })}
            </span>
          </p>
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery("");
                setCategoryFilter("");
                setDifficultyFilter("");
                setLessonFilter("");
              }}
            >
              {t("questions.clearFilters")}
            </Button>
          ) : null}
        </div>
      </Card>

      {items.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <HelpCircle className="size-5" />
          </span>
          <h2 className="text-h3 font-semibold text-foreground">{t("questions.emptyTitle")}</h2>
          <p className="max-w-md text-small text-muted-foreground">{t("questions.emptyBody")}</p>
          <Button type="button" onClick={openCreate}>
            <Plus aria-hidden="true" />
            <span>{t("questions.addButton")}</span>
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <CircleAlert className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-small text-muted-foreground">{t("questions.emptyFiltered")}</p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t("questions.columns.question")}</TableHead>
                <TableHead scope="col">{t("questions.columns.type")}</TableHead>
                <TableHead scope="col">{t("questions.columns.category")}</TableHead>
                <TableHead scope="col">{t("questions.columns.difficulty")}</TableHead>
                <TableHead scope="col">{t("questions.columns.lesson")}</TableHead>
                <TableHead scope="col">{t("questions.columns.status")}</TableHead>
                <TableHead scope="col">{t("questions.columns.updatedAt")}</TableHead>
                <TableHead scope="col" className="text-end">
                  {t("questions.columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="align-top">
                    <div className="flex items-start gap-3">
                      {item.imageUrl ? (
                        <span className="block size-14 shrink-0 overflow-hidden rounded-md border border-border bg-background">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.imageUrl}
                            alt=""
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        </span>
                      ) : null}
                      <div className="min-w-0">
                        <p className="max-w-md text-small font-semibold text-foreground">
                          {item.prompt}
                        </p>
                        <p className="mt-1 text-caption text-muted-foreground">
                          {t("questions.optionsCount", { count: item.options.length })}
                          {item.options.filter((option) => option.isCorrect).length > 0
                            ? ` · ${t("questions.correctOptions", {
                                count: item.options.filter((option) => option.isCorrect).length,
                              })}`
                            : ""}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant={item.questionType === "multiple" ? "secondary" : "outline"}>
                      {item.questionType === "multiple"
                        ? t("questions.types.multiple")
                        : t("questions.types.single")}
                    </Badge>
                  </TableCell>
                  <TableCell className="align-top">
                    {item.category ? (
                      <Badge variant="secondary">{item.category}</Badge>
                    ) : (
                      <span className="text-caption text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="align-top text-small text-foreground">
                    {difficultyLabel(item.difficulty)}
                  </TableCell>
                  <TableCell className="align-top text-small text-foreground">
                    {item.lessonId ? (
                      <span className="line-clamp-2 max-w-44">
                        {lessonTitleById.get(item.lessonId) ?? item.lessonTitle ?? item.lessonId}
                      </span>
                    ) : (
                      <span className="text-caption text-muted-foreground">
                        {t("questions.noLesson")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant={item.isPublished ? "default" : "outline"}>
                      {item.isPublished ? t("questions.published") : t("questions.draft")}
                    </Badge>
                  </TableCell>
                  <TableCell className="align-top text-caption whitespace-nowrap text-muted-foreground">
                    {formatDate(item.updatedAt, locale)}
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEdit(item)}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        <span>{t("common.edit")}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => togglePublished(item)}
                        disabled={togglingPublished.has(item.id)}
                      >
                        {togglingPublished.has(item.id) ? (
                          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Power className="size-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {togglingPublished.has(item.id)
                            ? t("common.saving")
                            : item.isPublished
                              ? t("common.unpublish")
                              : t("common.publish")}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        <span>{t("common.delete")}</span>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={formOpen} onOpenChange={handleFormOpenChange}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? t("questions.form.editTitle") : t("questions.form.createTitle")}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? t("questions.form.editDescription")
                : t("questions.form.createDescription")}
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
              <Label htmlFor="question-prompt">{t("questions.form.promptLabel")}</Label>
              <Textarea
                id="question-prompt"
                value={form.prompt}
                onChange={(event) =>
                  setForm((current) => ({ ...current, prompt: event.target.value }))
                }
                placeholder={t("questions.form.promptPlaceholder")}
                maxLength={1000}
                rows={3}
                required
                disabled={saving}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label>{t("questions.form.typeLabel")}</Label>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["single", "multiple"] as const).map((type) => {
                  const active = form.questionType === type;
                  return (
                    <label
                      key={type}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                        active ? "border-primary bg-secondary/50" : "border-border bg-background",
                      )}
                    >
                      <input
                        type="radio"
                        name="question-type"
                        checked={active}
                        onChange={() => setQuestionType(type)}
                        disabled={saving}
                        className="mt-0.5 size-4 accent-primary"
                      />
                      <span>
                        <span className="block text-small font-semibold text-foreground">
                          {type === "single"
                            ? t("questions.types.single")
                            : t("questions.types.multiple")}
                        </span>
                        <span className="mt-0.5 block text-caption text-muted-foreground">
                          {type === "single"
                            ? t("questions.form.typeSingleHint")
                            : t("questions.form.typeMultipleHint")}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label>{t("questions.form.optionsLabel")}</Label>
                <span className="text-caption text-muted-foreground">
                  {t("questions.form.optionsHint")}
                </span>
              </div>
              <ul className="flex flex-col gap-2">
                {form.options.map((option, index) => (
                  <li key={index} className="flex items-center gap-2">
                    <label
                      className={cn(
                        "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors",
                        option.isCorrect
                          ? "border-success bg-success-soft text-success"
                          : "border-border bg-background text-muted-foreground hover:bg-muted",
                      )}
                      title={t("questions.form.optionCorrect")}
                    >
                      <input
                        type={form.questionType === "single" ? "radio" : "checkbox"}
                        name={form.questionType === "single" ? "correct-option" : undefined}
                        checked={option.isCorrect}
                        onChange={() => toggleCorrect(index)}
                        disabled={saving}
                        className="sr-only"
                        aria-label={t("questions.form.optionCorrectAria", { index: index + 1 })}
                      />
                      <Check className="size-4" aria-hidden="true" />
                    </label>
                    <Input
                      value={option.text}
                      onChange={(event) => setOptionText(index, event.target.value)}
                      placeholder={t("questions.form.optionPlaceholder", { index: index + 1 })}
                      maxLength={500}
                      disabled={saving}
                      aria-label={t("questions.form.optionPlaceholder", { index: index + 1 })}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="size-11 shrink-0 px-0 text-muted-foreground hover:text-destructive"
                      onClick={() => removeOption(index)}
                      disabled={saving || form.options.length <= 2}
                      aria-label={t("questions.form.removeOptionAria", { index: index + 1 })}
                      title={t("questions.form.removeOption")}
                    >
                      <X className="size-4" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addOption}
                  disabled={saving || form.options.length >= 8}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>{t("questions.form.addOption")}</span>
                </Button>
              </div>
              <p className="text-caption text-muted-foreground">
                {t("questions.form.optionsCorrectHint")}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="question-explanation-darija">
                  {t("questions.form.explanationDarijaLabel")}
                </Label>
                <Textarea
                  id="question-explanation-darija"
                  value={form.explanationDarija}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      explanationDarija: event.target.value,
                    }))
                  }
                  placeholder={t("questions.form.explanationDarijaPlaceholder")}
                  maxLength={2000}
                  rows={3}
                  disabled={saving}
                  dir="auto"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="question-explanation-spanish">
                  {t("questions.form.explanationSpanishLabel")}
                </Label>
                <Textarea
                  id="question-explanation-spanish"
                  value={form.explanationSpanish}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      explanationSpanish: event.target.value,
                    }))
                  }
                  placeholder={t("questions.form.explanationSpanishPlaceholder")}
                  maxLength={2000}
                  rows={3}
                  disabled={saving}
                  dir="ltr"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="question-form-category">
                  <span>{t("questions.form.categoryLabel")}</span>
                  <span className="font-normal text-muted-foreground"> ({t("form.optional")})</span>
                </Label>
                <Input
                  id="question-form-category"
                  value={form.category}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, category: event.target.value }))
                  }
                  placeholder={t("questions.form.categoryPlaceholder")}
                  maxLength={80}
                  list="question-category-options"
                  disabled={saving}
                />
                <datalist id="question-category-options">
                  {categoryOptions.map((category) => (
                    <option key={category} value={category} />
                  ))}
                </datalist>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="question-form-difficulty">
                  {t("questions.form.difficultyLabel")}
                </Label>
                <select
                  id="question-form-difficulty"
                  value={form.difficulty}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      difficulty: event.target.value as QuestionDifficulty,
                    }))
                  }
                  disabled={saving}
                  className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
                >
                  {DIFFICULTIES.map((difficulty) => (
                    <option key={difficulty} value={difficulty}>
                      {difficultyLabel(difficulty)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="question-form-lesson">{t("questions.form.lessonLabel")}</Label>
              <select
                id="question-form-lesson"
                value={form.lessonId}
                onChange={(event) =>
                  setForm((current) => ({ ...current, lessonId: event.target.value }))
                }
                disabled={saving}
                className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
              >
                <option value="">{t("questions.form.lessonNone")}</option>
                {lessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>
                    {lesson.title} — {lesson.courseTitle}
                  </option>
                ))}
              </select>
              <p className="text-caption text-muted-foreground">{t("questions.form.lessonHint")}</p>
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3.5">
              <p className="text-small font-semibold text-foreground">
                {t("questions.image.title")}
              </p>
              {editing ? (
                <>
                  <p className="text-caption text-muted-foreground">
                    {t("questions.image.description")}
                  </p>
                  {imageUrl ? (
                    <div className="flex flex-wrap items-end gap-3">
                      <span className="block h-24 w-36 overflow-hidden rounded-md border border-border bg-surface">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={imageUrl} alt="" className="size-full object-contain" />
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => imageInputRef.current?.click()}
                          disabled={saving || imageUploading || imageRemoving}
                        >
                          {imageUploading ? (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Upload className="size-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {imageUploading
                              ? t("questions.image.uploading")
                              : t("questions.image.replace")}
                          </span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive-outline"
                          onClick={() => void removeImage()}
                          disabled={saving || imageUploading || imageRemoving}
                        >
                          {imageRemoving ? (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          )}
                          <span>{t("questions.image.remove")}</span>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => imageInputRef.current?.click()}
                        disabled={saving || imageUploading || imageRemoving}
                      >
                        {imageUploading ? (
                          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="size-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {imageUploading
                            ? t("questions.image.uploading")
                            : t("questions.image.upload")}
                        </span>
                      </Button>
                      <span className="text-caption text-muted-foreground">
                        {t("questions.image.formats")}
                      </span>
                    </div>
                  )}
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept={IMAGE_TYPES.join(",")}
                    className="sr-only"
                    onChange={(event) => void uploadImage(event.target.files?.[0])}
                  />
                </>
              ) : (
                <p className="text-caption text-muted-foreground">
                  {t("questions.image.saveFirst")}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3.5">
              <p className="text-small font-semibold text-foreground">
                {t("questions.correctionVideo.title")}
              </p>
              {editing ? (
                <>
                  <p className="text-caption text-muted-foreground">
                    {t("questions.correctionVideo.description")}
                  </p>
                  {correctionVideoUrl ? (
                    <div className="flex flex-wrap items-end gap-3">
                      <span className="block max-w-xs truncate text-small text-muted-foreground">
                        {correctionVideoUrl}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <Input
                          value={form.correctionVideoUrl}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              correctionVideoUrl: event.target.value,
                            }))
                          }
                          placeholder={t("questions.correctionVideo.placeholder")}
                          maxLength={500}
                          disabled={saving || correctionVideoSaving}
                          className="flex-1"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            form.correctionVideoUrl.trim() === correctionVideoUrl
                              ? "outline"
                              : "default"
                          }
                          onClick={async () => {
                            setCorrectionVideoSaving(true);
                            try {
                              const result = await updateQuestionCorrectionVideoGdriveAction(
                                editing!.id,
                                form.correctionVideoUrl.trim() || null,
                              );
                              if (!result.ok) {
                                console.error(
                                  "[video-quiz] Failed to save correction video URL:",
                                  result.error,
                                );
                                setFormError(t(actionErrorKey(result.error) as never));
                                return;
                              }
                              setCorrectionVideoUrl(form.correctionVideoUrl.trim() || null);
                              toast.success(t("questions.correctionVideo.saved"));
                            } catch (error) {
                              console.error(
                                "[video-quiz] Unexpected error saving correction video URL:",
                                error,
                              );
                              toast.error(t("questions.errors.unexpected"));
                            } finally {
                              setCorrectionVideoSaving(false);
                            }
                          }}
                          disabled={saving || correctionVideoSaving}
                        >
                          {correctionVideoSaving ? (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Save className="size-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {correctionVideoSaving
                              ? t("common.saving")
                              : t("questions.correctionVideo.save")}
                          </span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive-outline"
                          onClick={async () => {
                            setCorrectionVideoSaving(true);
                            try {
                              const result = await updateQuestionCorrectionVideoGdriveAction(
                                editing!.id,
                                null,
                              );
                              if (!result.ok) {
                                setFormError(t(actionErrorKey(result.error) as never));
                                return;
                              }
                              setForm((current) => ({
                                ...current,
                                correctionVideoUrl: "",
                              }));
                              setCorrectionVideoUrl(null);
                              toast.success(t("questions.correctionVideo.removed"));
                            } catch (error) {
                              console.error(error);
                              toast.error(t("questions.errors.unexpected"));
                            } finally {
                              setCorrectionVideoSaving(false);
                            }
                          }}
                          disabled={saving || correctionVideoSaving}
                        >
                          {correctionVideoSaving ? (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          )}
                          <span>{t("questions.correctionVideo.remove")}</span>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <Input
                        value={form.correctionVideoUrl}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            correctionVideoUrl: event.target.value,
                          }))
                        }
                        placeholder={t("questions.correctionVideo.placeholder")}
                        maxLength={500}
                        disabled={saving || correctionVideoSaving}
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        onClick={async () => {
                          setCorrectionVideoSaving(true);
                          try {
                            const result = await updateQuestionCorrectionVideoGdriveAction(
                              editing!.id,
                              form.correctionVideoUrl.trim() || null,
                            );
                            if (!result.ok) {
                              setFormError(t(actionErrorKey(result.error) as never));
                              return;
                            }
                            setCorrectionVideoUrl(form.correctionVideoUrl.trim() || null);
                            toast.success(t("questions.correctionVideo.saved"));
                          } catch (error) {
                            console.error(
                              "[video-quiz] Unexpected error saving correction video URL:",
                              error,
                            );
                            toast.error(t("questions.errors.unexpected"));
                          } finally {
                            setCorrectionVideoSaving(false);
                          }
                        }}
                        disabled={
                          saving || correctionVideoSaving || !form.correctionVideoUrl.trim()
                        }
                      >
                        {correctionVideoSaving ? (
                          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Save className="size-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {correctionVideoSaving
                            ? t("common.saving")
                            : t("questions.correctionVideo.save")}
                        </span>
                      </Button>
                    </div>
                  )}
                  <span className="text-caption text-muted-foreground">
                    {t("questions.correctionVideo.hint")}
                  </span>
                </>
              ) : (
                <p className="text-caption text-muted-foreground">
                  {t("questions.correctionVideo.saveFirst")}
                </p>
              )}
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
                  {t("questions.form.publishedLabel")}
                </span>
                <span className="mt-0.5 block text-caption text-muted-foreground">
                  {t("questions.form.publishedHint")}
                </span>
              </span>
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={saving || imageUploading || imageRemoving}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={saving || imageUploading || imageRemoving}>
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

      <Dialog open={bulkOpen} onOpenChange={handleBulkOpenChange}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("questions.bulk.title")}</DialogTitle>
            <DialogDescription>{t("questions.bulk.description")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitBulk} noValidate className="flex flex-col gap-4">
            {bulkError ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-3.5 text-small text-destructive"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <p className="font-medium">{bulkError}</p>
              </div>
            ) : null}
            {bulkResult ? (
              <div
                role="status"
                className="rounded-lg border border-border bg-success-soft p-3.5 text-small text-success"
              >
                {t("questions.bulk.imported", {
                  imported: bulkResult.imported,
                  skipped: bulkResult.skipped,
                })}
              </div>
            ) : null}
            <div className="rounded-lg border border-border bg-background p-3.5 text-caption text-muted-foreground">
              <p className="font-semibold text-foreground">{t("questions.bulk.formatTitle")}</p>
              <p className="mt-1">{t("questions.bulk.formatHint")}</p>
              <code
                className="mt-2 block overflow-x-auto rounded bg-surface px-2 py-1.5 font-latin text-caption whitespace-pre text-foreground"
                dir="ltr"
              >
                {
                  "¿Cuál es la velocidad máxima en autovía? | 90 km/h | 100 km/h | 120 km/h | 130 km/h | 3 | Velocidad | easy | ... | ..."
                }
              </code>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="questions-bulk-text">{t("questions.bulk.textLabel")}</Label>
              <Textarea
                id="questions-bulk-text"
                value={bulkText}
                onChange={(event) => setBulkText(event.target.value)}
                placeholder={t("questions.bulk.placeholder")}
                rows={9}
                disabled={importing}
                className="font-latin"
                dir="ltr"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleBulkOpenChange(false)}
                disabled={importing}
              >
                {t("common.close")}
              </Button>
              <Button type="submit" disabled={importing || !bulkText.trim()}>
                {importing ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload aria-hidden="true" />
                )}
                <span>
                  {importing ? t("questions.bulk.importing") : t("questions.bulk.submit")}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("questions.deleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("questions.deleteConfirmDescription")}
              {deleteTarget ? (
                <span className="mt-2 block font-semibold text-foreground">
                  {deleteTarget.prompt}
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

export { AdminQuestionsManager };
