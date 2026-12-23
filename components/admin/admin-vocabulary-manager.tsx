"use client";

import * as React from "react";
import {
  CircleAlert,
  Languages,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import {
  bulkImportVocabularyAction,
  createVocabularyAction,
  deleteVocabularyAction,
  updateVocabularyAction,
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
import type { AdminVocabulary } from "@/lib/data/vocabulary";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type LessonOption = { id: string; title: string; courseTitle: string };

type VocabularyManagerProps = {
  locale: string;
  items: AdminVocabulary[];
  categories: string[];
  lessons: LessonOption[];
};

type FormState = {
  spanish: string;
  darija: string;
  french: string;
  category: string;
  notes: string;
  lessonIds: string[];
};

const EMPTY_FORM: FormState = {
  spanish: "",
  darija: "",
  french: "",
  category: "",
  notes: "",
  lessonIds: [],
};

function actionErrorKey(code: string) {
  if (code === "unauthorized") return "errors.unauthorized";
  if (code === "notFound") return "errors.notFound";
  if (code === "validation") return "errors.validation";
  return "errors.unexpected";
}

function AdminVocabularyManager({ locale, items, categories, lessons }: VocabularyManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();

  const [query, setQuery] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AdminVocabulary | null>(null);
  const [form, setForm] = React.useState<FormState>(EMPTY_FORM);
  const [lessonQuery, setLessonQuery] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<AdminVocabulary | null>(null);
  const [deleting, setDeleting] = React.useState(false);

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
    for (const item of items) if (form.category.trim()) set.add(form.category.trim());
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [categories, items, form.category]);

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (!needle) return true;
      return [item.spanish, item.darija, item.french, item.category, item.notes].some((value) =>
        value.toLowerCase().includes(needle),
      );
    });
  }, [items, query, categoryFilter]);

  const filteredLessons = React.useMemo(() => {
    const needle = lessonQuery.trim().toLowerCase();
    if (!needle) return lessons;
    return lessons.filter((lesson) =>
      `${lesson.courseTitle} ${lesson.title}`.toLowerCase().includes(needle),
    );
  }, [lessons, lessonQuery]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setLessonQuery("");
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (item: AdminVocabulary) => {
    setEditing(item);
    setForm({
      spanish: item.spanish,
      darija: item.darija,
      french: item.french,
      category: item.category,
      notes: item.notes,
      lessonIds: item.lessonIds,
    });
    setLessonQuery("");
    setFormError(null);
    setFormOpen(true);
  };

  const handleFormOpenChange = (open: boolean) => {
    if (saving) return;
    setFormOpen(open);
  };

  const toggleLesson = (lessonId: string) => {
    setForm((current) => ({
      ...current,
      lessonIds: current.lessonIds.includes(lessonId)
        ? current.lessonIds.filter((id) => id !== lessonId)
        : [...current.lessonIds, lessonId],
    }));
  };

  const submitForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const payload = {
      spanish: form.spanish.trim(),
      darija: form.darija.trim(),
      french: form.french.trim(),
      category: form.category.trim(),
      notes: form.notes.trim(),
      lessonIds: form.lessonIds,
    };

    if (!payload.spanish || !payload.darija) {
      setFormError(t("vocabulary.errors.validation"));
      return;
    }

    setSaving(true);
    void (async () => {
      try {
        const result = editing
          ? await updateVocabularyAction(editing.id, payload)
          : await createVocabularyAction(payload);
        if (!result.ok) {
          setFormError(t(actionErrorKey(result.error) as never));
          return;
        }
        toast.success(t(editing ? "vocabulary.form.saved" : "vocabulary.form.created"));
        setFormOpen(false);
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setFormError(t("vocabulary.errors.unexpected"));
      } finally {
        setSaving(false);
      }
    })();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteVocabularyAction(deleteTarget.id);
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t("vocabulary.deleteSuccess"));
      setDeleteTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("vocabulary.errors.unexpected"));
    } finally {
      setDeleting(false);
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
      setBulkError(t("vocabulary.errors.validation"));
      return;
    }
    setImporting(true);
    void (async () => {
      try {
        const result = await bulkImportVocabularyAction(bulkText);
        if (!result.ok) {
          setBulkError(t(actionErrorKey(result.error) as never));
          return;
        }
        setBulkResult({ imported: result.imported, skipped: result.skipped });
        setBulkText("");
        toast.success(
          t("vocabulary.bulk.imported", { imported: result.imported, skipped: result.skipped }),
        );
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setBulkError(t("vocabulary.errors.unexpected"));
      } finally {
        setImporting(false);
      }
    })();
  };

  const hasFilters = Boolean(query.trim() || categoryFilter);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={openCreate}>
          <Plus aria-hidden="true" />
          <span>{t("vocabulary.addButton")}</span>
        </Button>
        <Button type="button" variant="outline" onClick={() => setBulkOpen(true)}>
          <Upload aria-hidden="true" />
          <span>{t("vocabulary.bulkButton")}</span>
        </Button>
      </div>

      <Card className="p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] md:items-end">
          <div className="flex flex-col gap-2">
            <Label htmlFor="vocab-search">{t("vocabulary.searchLabel")}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="vocab-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("vocabulary.searchPlaceholder")}
                className="ps-10"
                maxLength={120}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="vocab-category">{t("vocabulary.categoryFilterLabel")}</Label>
            <select
              id="vocab-category"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
            >
              <option value="">{t("vocabulary.allCategories")}</option>
              {categoryOptions.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setQuery("");
                setCategoryFilter("");
              }}
            >
              {t("vocabulary.clearFilters")}
            </Button>
          ) : null}
        </div>
        <p className="mt-3 flex items-center gap-2 text-caption text-muted-foreground" role="status">
          <Languages className="size-4 shrink-0" aria-hidden="true" />
          <span>
            {hasFilters
              ? t("vocabulary.resultsFiltered", { count: filtered.length })
              : t("vocabulary.resultsCount", { count: filtered.length })}
          </span>
        </p>
      </Card>

      {items.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <Languages className="size-5" />
          </span>
          <h2 className="text-h3 font-semibold text-foreground">{t("vocabulary.emptyTitle")}</h2>
          <p className="max-w-md text-small text-muted-foreground">
            {t("vocabulary.emptyBody")}
          </p>
          <Button type="button" onClick={openCreate}>
            <Plus aria-hidden="true" />
            <span>{t("vocabulary.addButton")}</span>
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <CircleAlert className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-small text-muted-foreground">{t("vocabulary.emptyFiltered")}</p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t("vocabulary.columns.spanish")}</TableHead>
                <TableHead scope="col">{t("vocabulary.columns.darija")}</TableHead>
                <TableHead scope="col">{t("vocabulary.columns.french")}</TableHead>
                <TableHead scope="col">{t("vocabulary.columns.category")}</TableHead>
                <TableHead scope="col">{t("vocabulary.columns.lessons")}</TableHead>
                <TableHead scope="col">{t("vocabulary.columns.updatedAt")}</TableHead>
                <TableHead scope="col" className="text-end">
                  {t("vocabulary.columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="align-top">
                    <p className="text-small font-semibold text-foreground" dir="ltr">
                      {item.spanish}
                    </p>
                    {item.notes ? (
                      <p className="mt-1 max-w-xs text-caption text-muted-foreground">
                        {item.notes}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className="align-top text-small text-foreground">
                    <span dir="auto">{item.darija}</span>
                  </TableCell>
                  <TableCell className="align-top text-small text-foreground">
                    {item.french ? (
                      <span dir="ltr">{item.french}</span>
                    ) : (
                      <span className="text-muted-foreground">{t("vocabulary.noFrench")}</span>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    {item.category ? (
                      <Badge variant="secondary">{item.category}</Badge>
                    ) : (
                      <span className="text-caption text-muted-foreground">
                        {t("vocabulary.noCategory")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    {item.lessonIds.length === 0 ? (
                      <span className="text-caption text-muted-foreground">
                        {t("vocabulary.noLessons")}
                      </span>
                    ) : (
                      <div className="flex max-w-xs flex-wrap gap-1">
                        {item.lessonIds.slice(0, 2).map((lessonId) => (
                          <Badge key={lessonId} variant="outline" className="max-w-full truncate">
                            {lessonTitleById.get(lessonId) ?? lessonId}
                          </Badge>
                        ))}
                        {item.lessonIds.length > 2 ? (
                          <Badge variant="secondary">
                            {t("vocabulary.moreLessons", { count: item.lessonIds.length - 2 })}
                          </Badge>
                        ) : null}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="align-top text-caption whitespace-nowrap text-muted-foreground">
                    {formatDate(item.updatedAt, locale)}
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button type="button" size="sm" variant="outline" onClick={() => openEdit(item)}>
                        <Pencil className="size-3.5" aria-hidden="true" />
                        <span>{t("common.edit")}</span>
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
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? t("vocabulary.form.editTitle") : t("vocabulary.form.createTitle")}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? t("vocabulary.form.editDescription")
                : t("vocabulary.form.createDescription")}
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

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="vocab-spanish">{t("vocabulary.form.spanishLabel")}</Label>
                <Input
                  id="vocab-spanish"
                  value={form.spanish}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, spanish: event.target.value }))
                  }
                  placeholder={t("vocabulary.form.spanishPlaceholder")}
                  maxLength={200}
                  required
                  disabled={saving}
                  dir="ltr"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="vocab-french">
                  <span>{t("vocabulary.form.frenchLabel")}</span>
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    ({t("form.optional")})
                  </span>
                </Label>
                <Input
                  id="vocab-french"
                  value={form.french}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, french: event.target.value }))
                  }
                  placeholder={t("vocabulary.form.frenchPlaceholder")}
                  maxLength={300}
                  disabled={saving}
                  dir="ltr"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="vocab-darija">{t("vocabulary.form.darijaLabel")}</Label>
              <Textarea
                id="vocab-darija"
                value={form.darija}
                onChange={(event) =>
                  setForm((current) => ({ ...current, darija: event.target.value }))
                }
                placeholder={t("vocabulary.form.darijaPlaceholder")}
                maxLength={300}
                rows={2}
                required
                disabled={saving}
                dir="auto"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="vocab-form-category">
                  <span>{t("vocabulary.form.categoryLabel")}</span>
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    ({t("form.optional")})
                  </span>
                </Label>
                <Input
                  id="vocab-form-category"
                  value={form.category}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, category: event.target.value }))
                  }
                  placeholder={t("vocabulary.form.categoryPlaceholder")}
                  maxLength={80}
                  list="vocab-category-options"
                  disabled={saving}
                />
                <datalist id="vocab-category-options">
                  {categoryOptions.map((category) => (
                    <option key={category} value={category} />
                  ))}
                </datalist>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="vocab-notes">
                  <span>{t("vocabulary.form.notesLabel")}</span>
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    ({t("form.optional")})
                  </span>
                </Label>
                <Textarea
                  id="vocab-notes"
                  value={form.notes}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, notes: event.target.value }))
                  }
                  placeholder={t("vocabulary.form.notesPlaceholder")}
                  maxLength={600}
                  rows={2}
                  disabled={saving}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label>{t("vocabulary.form.lessonsLabel")}</Label>
                <span className="text-caption text-muted-foreground">
                  {t("vocabulary.form.selectedCount", { count: form.lessonIds.length })}
                </span>
              </div>
              {lessons.length === 0 ? (
                <p className="rounded-lg border border-border bg-background p-3 text-caption text-muted-foreground">
                  {t("vocabulary.form.noLessonsAvailable")}
                </p>
              ) : (
                <>
                  <Input
                    type="search"
                    value={lessonQuery}
                    onChange={(event) => setLessonQuery(event.target.value)}
                    placeholder={t("vocabulary.form.lessonsSearchPlaceholder")}
                    maxLength={120}
                    disabled={saving}
                    aria-label={t("vocabulary.form.lessonsSearchPlaceholder")}
                  />
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-background p-1.5">
                    {filteredLessons.length === 0 ? (
                      <p className="p-2.5 text-caption text-muted-foreground">
                        {t("vocabulary.emptyFiltered")}
                      </p>
                    ) : (
                      filteredLessons.map((lesson) => (
                        <label
                          key={lesson.id}
                          className="flex cursor-pointer items-start gap-2.5 rounded-md px-2.5 py-2 text-small hover:bg-muted"
                        >
                          <input
                            type="checkbox"
                            checked={form.lessonIds.includes(lesson.id)}
                            onChange={() => toggleLesson(lesson.id)}
                            disabled={saving}
                            className="mt-0.5 size-4 accent-primary"
                          />
                          <span className="min-w-0">
                            <span className="block font-medium text-foreground">
                              {lesson.title}
                            </span>
                            <span className="block text-caption text-muted-foreground">
                              {lesson.courseTitle}
                            </span>
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                </>
              )}
              <p className="text-caption text-muted-foreground">
                {t("vocabulary.form.lessonsHint")}
              </p>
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
                  {saving
                    ? t("common.saving")
                    : editing
                      ? t("common.save")
                      : t("common.create")}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkOpen} onOpenChange={handleBulkOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("vocabulary.bulk.title")}</DialogTitle>
            <DialogDescription>{t("vocabulary.bulk.description")}</DialogDescription>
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
                {t("vocabulary.bulk.imported", {
                  imported: bulkResult.imported,
                  skipped: bulkResult.skipped,
                })}
              </div>
            ) : null}
            <div className="rounded-lg border border-border bg-background p-3.5 text-caption text-muted-foreground">
              <p className="font-semibold text-foreground">{t("vocabulary.bulk.formatTitle")}</p>
              <p className="mt-1">{t("vocabulary.bulk.formatHint")}</p>
              <code className="mt-2 block rounded bg-surface px-2 py-1.5 font-latin text-caption text-foreground" dir="ltr">
                semáforo | إشارة المرور | feu | Señales | Notas opcionales
              </code>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="vocab-bulk-text">{t("vocabulary.bulk.textLabel")}</Label>
              <Textarea
                id="vocab-bulk-text"
                value={bulkText}
                onChange={(event) => setBulkText(event.target.value)}
                placeholder={t("vocabulary.bulk.placeholder")}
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
                <span>{importing ? t("vocabulary.bulk.importing") : t("vocabulary.bulk.submit")}</span>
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
            <AlertDialogTitle>{t("vocabulary.deleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("vocabulary.deleteConfirmDescription")}
              {deleteTarget ? (
                <span className="mt-2 block font-semibold text-foreground" dir="ltr">
                  {deleteTarget.spanish}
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

export { AdminVocabularyManager };
