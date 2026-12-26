"use client";

import * as React from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  Save,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import {
  createCourseAction,
  createUnitAction,
  deleteCourseAction,
  deleteLessonAction,
  deleteUnitAction,
  removeCourseThumbnailAction,
  reorderCoursesAction,
  reorderLessonsAction,
  reorderUnitsAction,
  setLessonAccessAction,
  setLessonPublicationAction,
  updateCourseAction,
  updateUnitAction,
} from "@/app/actions/admin";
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
import { AdminMultiVideoUploadDialog } from "@/components/admin/admin-multi-video-upload-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import type {
  AdminCourse,
  AdminLesson,
  AdminUnit,
  CourseLanguage,
  LessonSections,
} from "@/lib/data/academy";
import { formatBytes, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

type SimpleResult = { ok: true } | { ok: false, error: string };

type AdminCoursesManagerProps = {
  courses: AdminCourse[];
  units: AdminUnit[];
  lessons: AdminLesson[];
  thumbnailMaxBytes: number;
};

type CourseDialogState = { open: boolean; course: AdminCourse | null };
type UnitDialogState = { open: boolean; courseId: string; unit: AdminUnit | null };

type DeleteTarget =
  | { kind: "course"; course: AdminCourse }
  | { kind: "unit"; unit: AdminUnit }
  | { kind: "lesson"; lesson: AdminLesson }
  | { kind: "courseThumbnail"; course: AdminCourse };

const COURSE_LANGUAGES: CourseLanguage[] = ["ar", "es", "fr", "mixed"];

const THUMBNAIL_ERROR_KEYS: Record<string, string> = {
  empty: "coursesManager.thumbnail.errors.empty",
  tooLarge: "coursesManager.thumbnail.errors.tooLarge",
  unsupportedType: "coursesManager.thumbnail.errors.unsupportedType",
  unauthorized: "errors.unauthorized",
  forbidden: "errors.forbidden",
  storageUnavailable: "errors.storageUnavailable",
  uploadFailed: "coursesManager.thumbnail.errors.uploadFailed",
  verificationFailed: "coursesManager.thumbnail.errors.uploadFailed",
  commitFailed: "coursesManager.thumbnail.errors.uploadFailed",
  network: "errors.network",
  unexpected: "errors.unexpected",
};

function mutationErrorKey(code: string) {
  switch (code) {
    case "unauthorized":
      return "errors.unauthorized";
    case "validation":
      return "errors.validation";
    case "notFound":
      return "errors.notFound";
    case "courseNotFound":
      return "errors.courseNotFound";
    case "videoRequired":
      return "errors.videoRequired";
    case "hasLessons":
      return "errors.hasLessons";
    case "invalidState":
      return "errors.invalidState";
    case "storageError":
      return "errors.storageError";
    default:
      return "errors.unexpected";
  }
}

function sortLessons(lessons: AdminLesson[]) {
  return [...lessons].sort(
    (a, b) =>
      a.lessonOrder - b.lessonOrder ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

function sortUnits(units: AdminUnit[]) {
  return [...units].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

/* -------------------------------------------------------------------------- */
/* Course form                                                                */
/* -------------------------------------------------------------------------- */

function CourseForm({
  course,
  onDone,
  onError,
  thumbnailMaxBytes,
}: {
  course: AdminCourse | null;
  onDone: (createdId?: string) => void;
  onError: (code: string) => void;
  thumbnailMaxBytes: number;
}) {
  const t = useTranslations("Admin");
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [title, setTitle] = React.useState(course?.title ?? "");
  const [description, setDescription] = React.useState(course?.description ?? "");
  const [language, setLanguage] = React.useState<CourseLanguage>(course?.language ?? "ar");
  const [sortOrder, setSortOrder] = React.useState(String(course?.sortOrder ?? 0));
  const [isPublished, setIsPublished] = React.useState(course?.isPublished ?? false);
  const [permitType, setPermitType] = React.useState<string>(
    (course as { permitType?: string } | null)?.permitType ?? "B",
  );
  const [thumbnailFile, setThumbnailFile] = React.useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = React.useState<string | null>(null);
  const [thumbnailUploading, setThumbnailUploading] = React.useState(false);

  const PERMIT_TYPES: readonly string[] = ["B", "A", "C", "D", "C+E"];

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;

    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    if (
      normalizedTitle.length < 2 ||
      normalizedTitle.length > 160 ||
      normalizedDescription.length > 5000 ||
      !/^\d+$/.test(sortOrder.trim()) ||
      Number(sortOrder) > 100000
    ) {
      onError("validation");
      return;
    }

    setPending(true);
    try {
      const payload = {
        title: normalizedTitle,
        description: normalizedDescription,
        language,
        sortOrder: Number(sortOrder),
        isPublished,
      };
      const result = course
        ? await updateCourseAction(course.id, payload)
        : await createCourseAction(payload);
      if (!result.ok) {
        onError(result.error);
        return;
      }
      toast.success(course ? t("courses.saved") : t("courses.created"));
      const createdId = !course && "id" in result ? (result as { id?: string }).id : undefined;

      // Upload course thumbnail right after creation so it shows on the public catalog.
      if (createdId && thumbnailFile) {
        setThumbnailUploading(true);
        try {
          const form = new FormData();
          form.append("file", thumbnailFile, thumbnailFile.name);
          const response = await fetch(
            `/api/admin/courses/${encodeURIComponent(createdId)}/thumbnail`,
            { method: "POST", body: form },
          );
          if (response.ok) {
            toast.success(t("coursesManager.thumbnail.uploaded" as never));
          } else {
            toast.error(t("coursesManager.thumbnail.errors.uploadFailed" as never));
          }
        } catch {
          toast.error(t("errors.unexpected"));
        } finally {
          setThumbnailUploading(false);
        }
      }

      onDone(createdId);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      onError("unexpected");
    } finally {
      setPending(false);
    }
  };

  const handleThumbnailChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const ext = lowerName.includes(".") ? lowerName.slice(lowerName.lastIndexOf(".") + 1) : "";
    const allowedExt = ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp";
    const maxLabel = formatBytes(thumbnailMaxBytes);
    if (!allowedExt) {
      toast.error(t("coursesManager.thumbnail.errors.unsupportedType" as never));
      return;
    }
    if (file.size <= 0) {
      toast.error(t("coursesManager.thumbnail.errors.empty" as never));
      return;
    }
    if (file.size > thumbnailMaxBytes) {
      toast.error(
        t("coursesManager.thumbnail.errors.tooLarge" as never, { maxSize: maxLabel } as never),
      );
      return;
    }
    setThumbnailFile(file);
    setThumbnailPreview(URL.createObjectURL(file));
    event.target.value = "";
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="course-title">{t("courses.titleLabel")}</Label>
        <Input
          id="course-title"
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t("courses.titlePlaceholder")}
          maxLength={160}
          required
          disabled={pending}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="course-description">{t("courses.descriptionLabel")}</Label>
        <Textarea
          id="course-description"
          name="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t("courses.descriptionPlaceholder")}
          maxLength={5000}
          rows={3}
          disabled={pending}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="course-language">{t("courses.languageLabel")}</Label>
          <select
            id="course-language"
            name="language"
            value={language}
            onChange={(event) => setLanguage(event.target.value as CourseLanguage)}
            disabled={pending}
            className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
          >
            {COURSE_LANGUAGES.map((value) => (
              <option key={value} value={value}>
                {t(`courses.languages.${value}` as never)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="course-order">{t("courses.sortOrderLabel")}</Label>
          <Input
            id="course-order"
            name="sortOrder"
            type="number"
            inputMode="numeric"
            min={0}
            max={100000}
            step={1}
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            required
            disabled={pending}
          />
          <p className="text-caption text-muted-foreground">{t("courses.sortOrderHint")}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="course-permit-type">{t("courses.permitTypeLabel")}</Label>
          <select
            id="course-permit-type"
            name="permitType"
            value={permitType}
            onChange={(event) => setPermitType(event.target.value)}
            disabled={pending}
            className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
          >
            {PERMIT_TYPES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <p className="text-caption text-muted-foreground">{t("courses.permitHint")}</p>
        </div>
      </div>

      {/* Course thumbnail upload (shown for new courses; replaces CourseThumbnailPanel after creation) */}
      <fieldset disabled={pending} className="flex flex-col gap-3 rounded-lg border p-4">
        <legend className="mb-1 text-small font-semibold text-foreground">
          {t("courses.thumbnailLabel")}
        </legend>
        <p className="text-caption text-muted-foreground">{t("courses.thumbnailHint")}</p>
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background"
          >
            {thumbnailPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnailPreview}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <ImageIcon className="size-6 text-muted-foreground" />
            )}
          </span>
          <div className="flex flex-col gap-2 min-w-0">
            <input
              id="course-thumbnail"
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              className="sr-only"
              tabIndex={-1}
              disabled={pending || thumbnailUploading}
              onChange={handleThumbnailChange}
            />
            <label
              htmlFor="course-thumbnail"
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-3 text-sm font-medium transition-colors",
                thumbnailFile
                  ? "border-brand-yellow-gold bg-brand-yellow-gold/5 text-brand-navy-deep"
                  : "border-border text-muted-foreground hover:border-brand-navy-deep hover:bg-background",
              )}
            >
              {thumbnailUploading ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  <span>{t("coursesManager.thumbnail.uploading")}</span>
                </>
              ) : thumbnailFile ? (
                <>
                  <ImageIcon className="size-4" aria-hidden="true" />
                  <span>
                    {thumbnailFile.name} ({formatBytes(thumbnailFile.size)})
                  </span>
                </>
              ) : (
                <>
                  <Upload className="size-4" aria-hidden="true" />
                  <span>{t("coursesManager.thumbnail.upload")}</span>
                </>
              )}
            </label>
            {thumbnailFile && !thumbnailUploading ? (
              <button
                type="button"
                onClick={() => {
                  setThumbnailFile(null);
                  setThumbnailPreview(null);
                }}
                className="text-caption text-destructive underline-offset-4 hover:underline"
                disabled={pending}
              >
                {t("coursesManager.thumbnail.remove")}
              </button>
            ) : null}
          </div>
        </div>
      </fieldset>
      <fieldset disabled={pending} className="flex flex-col gap-3">
        <legend className="mb-1 text-small font-semibold text-foreground">
          {t("courses.publishedLabel")} / {t("courses.draftLabel")}
        </legend>
        <label
          className={cn(
            "flex cursor-pointer items-start gap-3 rounded-lg border p-3",
            isPublished ? "border-primary bg-secondary/50" : "border-border bg-background",
          )}
        >
          <input
            type="radio"
            name="course-publication"
            checked={isPublished}
            onChange={() => setIsPublished(true)}
            className="mt-0.5 size-4 accent-primary"
          />
          <span>
            <span className="block text-small font-semibold text-foreground">
              {t("courses.publishedLabel")}
            </span>
            <span className="mt-0.5 block text-caption text-muted-foreground">
              {t("courses.publishedHint")}
            </span>
          </span>
        </label>
        <label
          className={cn(
            "flex cursor-pointer items-start gap-3 rounded-lg border p-3",
            !isPublished ? "border-primary bg-secondary/50" : "border-border bg-background",
          )}
        >
          <input
            type="radio"
            name="course-publication"
            checked={!isPublished}
            onChange={() => setIsPublished(false)}
            className="mt-0.5 size-4 accent-primary"
          />
          <span>
            <span className="block text-small font-semibold text-foreground">
              {t("courses.draftLabel")}
            </span>
            <span className="mt-0.5 block text-caption text-muted-foreground">
              {t("courses.draftHint")}
            </span>
          </span>
        </label>
      </fieldset>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone()} disabled={pending}>
          {t("courses.cancel")}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : course ? (
            <Save className="size-4" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          <span>
            {pending
              ? course
                ? t("courses.saving")
                : t("courses.creating")
              : course
                ? t("courses.save")
                : t("courses.create")}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Unit form                                                                  */
/* -------------------------------------------------------------------------- */

function UnitForm({
  courseId,
  unit,
  nextOrder,
  onDone,
  onError,
  thumbnailMaxBytes,
}: {
  courseId: string;
  unit: AdminUnit | null;
  nextOrder: number;
  onDone: () => void;
  onError: (code: string) => void;
  thumbnailMaxBytes: number;
}) {
  const t = useTranslations("Admin");
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [title, setTitle] = React.useState(unit?.title ?? "");
  const [description, setDescription] = React.useState(unit?.description ?? "");
  const [sortOrder, setSortOrder] = React.useState(String(unit?.sortOrder ?? nextOrder));
  const [isPublished, setIsPublished] = React.useState(unit?.isPublished ?? true);
  const [thumbnailFile, setThumbnailFile] = React.useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = React.useState<string | null>(null);
  const [thumbnailUploading, setThumbnailUploading] = React.useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;

    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    if (
      normalizedTitle.length < 2 ||
      normalizedTitle.length > 160 ||
      normalizedDescription.length > 5000 ||
      !/^\d+$/.test(sortOrder.trim()) ||
      Number(sortOrder) > 100000
    ) {
      onError("validation");
      return;
    }

    setPending(true);
    try {
      const payload = {
        courseId,
        title: normalizedTitle,
        description: normalizedDescription,
        sortOrder: Number(sortOrder),
        isPublished,
      };
      const result = unit
        ? await updateUnitAction(unit.id, payload)
        : await createUnitAction(payload);
      if (!result.ok) {
        onError(result.error);
        return;
      }
      toast.success(unit ? t("coursesManager.unitForm.saved") : t("coursesManager.unitForm.created"));
      const createdId = unit ? unit.id : undefined;

      // Upload unit thumbnail right after creation so it shows on the course page.
      if (createdId && thumbnailFile) {
        setThumbnailUploading(true);
        try {
          const form = new FormData();
          form.append("file", thumbnailFile, thumbnailFile.name);
          const response = await fetch(
            `/api/admin/units/${encodeURIComponent(createdId)}/thumbnail`,
            { method: "POST", body: form },
          );
          if (response.ok) {
            toast.success(t("coursesManager.thumbnail.uploaded" as never));
          } else {
            toast.error(t("coursesManager.thumbnail.errors.uploadFailed" as never));
          }
        } catch {
          toast.error(t("errors.unexpected"));
        } finally {
          setThumbnailUploading(false);
        }
      }

      onDone();
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      onError("unexpected");
    } finally {
      setPending(false);
    }
  };

  const handleThumbnailChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const ext = lowerName.includes(".") ? lowerName.slice(lowerName.lastIndexOf(".") + 1) : "";
    const allowedExt = ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp";
    const maxLabel = formatBytes(thumbnailMaxBytes);
    if (!allowedExt) {
      toast.error(t("coursesManager.thumbnail.errors.unsupportedType" as never));
      return;
    }
    if (file.size <= 0) {
      toast.error(t("coursesManager.thumbnail.errors.empty" as never));
      return;
    }
    if (file.size > thumbnailMaxBytes) {
      toast.error(
        t("coursesManager.thumbnail.errors.tooLarge" as never, { maxSize: maxLabel } as never),
      );
      return;
    }
    setThumbnailFile(file);
    setThumbnailPreview(URL.createObjectURL(file));
    event.target.value = "";
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="unit-title">{t("coursesManager.unitForm.titleLabel")}</Label>
        <Input
          id="unit-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t("coursesManager.unitForm.titlePlaceholder")}
          maxLength={160}
          required
          disabled={pending}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="unit-description">{t("coursesManager.unitForm.descriptionLabel")}</Label>
        <Textarea
          id="unit-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t("coursesManager.unitForm.descriptionPlaceholder")}
          maxLength={5000}
          rows={3}
          disabled={pending}
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="unit-order">{t("courses.sortOrderLabel")}</Label>
          <Input
            id="unit-order"
            type="number"
            inputMode="numeric"
            min={0}
            max={100000}
            step={1}
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            required
            disabled={pending}
          />
          <p className="text-caption text-muted-foreground">{t("courses.sortOrderHint")}</p>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-small font-medium text-foreground">
            {t("coursesManager.unitForm.publicationLabel")}
          </span>
          <label
            className={cn(
              "flex flex-1 cursor-pointer items-center gap-3 rounded-lg border p-3",
              isPublished ? "border-primary bg-secondary/50" : "border-border bg-background",
            )}
          >
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(event) => setIsPublished(event.target.checked)}
              disabled={pending}
              className="size-4 accent-primary"
            />
            <span>
              <span className="block text-small font-semibold text-foreground">
                {t("coursesManager.unitForm.publishedLabel")}
              </span>
              <span className="mt-0.5 block text-caption text-muted-foreground">
                {t("coursesManager.unitForm.publishedHint")}
              </span>
            </span>
          </label>
        </div>
      </div>

      {/* Unit thumbnail upload */}
      <fieldset disabled={pending} className="flex flex-col gap-3 rounded-lg border p-4">
        <legend className="mb-1 text-small font-semibold text-foreground">
          {t("coursesManager.unitForm.thumbnailLabel")}
        </legend>
        <p className="text-caption text-muted-foreground">
          {t("coursesManager.unitForm.thumbnailHint")}
        </p>
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background"
          >
            {thumbnailPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnailPreview}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <ImageIcon className="size-6 text-muted-foreground" />
            )}
          </span>
          <div className="flex flex-col gap-2 min-w-0">
            <input
              id="unit-thumbnail"
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              className="sr-only"
              tabIndex={-1}
              disabled={pending || thumbnailUploading}
              onChange={handleThumbnailChange}
            />
            <label
              htmlFor="unit-thumbnail"
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-3 text-sm font-medium transition-colors",
                thumbnailFile
                  ? "border-brand-yellow-gold bg-brand-yellow-gold/5 text-brand-navy-deep"
                  : "border-border text-muted-foreground hover:border-brand-navy-deep hover:bg-background",
              )}
            >
              {thumbnailUploading ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  <span>{t("coursesManager.thumbnail.uploading")}</span>
                </>
              ) : thumbnailFile ? (
                <>
                  <ImageIcon className="size-4" aria-hidden="true" />
                  <span>
                    {thumbnailFile.name} ({formatBytes(thumbnailFile.size)})
                  </span>
                </>
              ) : (
                <>
                  <Upload className="size-4" aria-hidden="true" />
                  <span>{t("coursesManager.thumbnail.upload")}</span>
                </>
              )}
            </label>
            {thumbnailFile && !thumbnailUploading ? (
              <button
                type="button"
                onClick={() => {
                  setThumbnailFile(null);
                  setThumbnailPreview(null);
                }}
                className="text-caption text-destructive underline-offset-4 hover:underline"
                disabled={pending}
              >
                {t("coursesManager.thumbnail.remove")}
              </button>
            ) : null}
          </div>
        </div>
      </fieldset>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          {t("courses.cancel")}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : unit ? (
            <Save className="size-4" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          <span>
            {pending
              ? unit
                ? t("courses.saving")
                : t("courses.creating")
              : unit
                ? t("coursesManager.unitForm.save")
                : t("coursesManager.unitForm.create")}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Course thumbnail panel                                                     */
/* -------------------------------------------------------------------------- */

function CourseThumbnailPanel({
  course,
  maxBytes,
  onRemove,
}: {
  course: AdminCourse;
  maxBytes: number;
  onRemove: (course: AdminCourse) => void;
}) {
  const t = useTranslations("Admin");
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = React.useState(false);

  const maxLabel = formatBytes(maxBytes);

  const upload = async (file: File) => {
    if (uploading) return;
    const lowerName = file.name.toLowerCase();
    const ext = lowerName.includes(".") ? lowerName.slice(lowerName.lastIndexOf(".") + 1) : "";
    const declared = (file.type || "").toLowerCase().split(";")[0]?.trim() ?? "";
    const allowedExt = ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp";
    const allowedMime =
      !declared ||
      declared === "application/octet-stream" ||
      declared === "image/png" ||
      declared === "image/jpeg" ||
      declared === "image/webp";

    if (!allowedExt || !allowedMime) {
      toast.error(t("coursesManager.thumbnail.errors.unsupportedType" as never));
      return;
    }
    if (file.size <= 0) {
      toast.error(t("coursesManager.thumbnail.errors.empty" as never));
      return;
    }
    if (file.size > maxBytes) {
      toast.error(
        t("coursesManager.thumbnail.errors.tooLarge" as never, { maxSize: maxLabel } as never),
      );
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file, file.name);
      const response = await fetch(
        `/api/admin/courses/${encodeURIComponent(course.id)}/thumbnail`,
        { method: "POST", body: form },
      );
      let payload: { ok?: boolean; error?: string } = {};
      try {
        payload = (await response.json()) as { ok?: boolean; error?: string };
      } catch {
        payload = {};
      }
      if (response.ok && payload.ok === true) {
        toast.success(
          course.hasThumbnail
            ? t("coursesManager.thumbnail.replaced" as never)
            : t("coursesManager.thumbnail.uploaded" as never),
        );
        router.refresh();
      } else {
        const key = THUMBNAIL_ERROR_KEYS[payload.error ?? ""] ?? "errors.unexpected";
        toast.error(
          key === "coursesManager.thumbnail.errors.tooLarge"
            ? t(
                "coursesManager.thumbnail.errors.tooLarge" as never,
                { maxSize: maxLabel } as never,
              )
            : t(key as never),
        );
      }
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("errors.unexpected"));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-background text-primary"
        >
          {course.hasThumbnail ? (
            <Image
              src={`/api/courses/${encodeURIComponent(course.id)}/thumbnail?v=${encodeURIComponent(course.updatedAt)}`}
              alt=""
              width={80}
              height={45}
              unoptimized
              className="size-full object-cover"
            />
          ) : (
            <ImageIcon className="size-5" />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-small font-semibold text-foreground">
            {t("coursesManager.thumbnail.title")}
          </p>
          <p className="mt-0.5 text-caption text-muted-foreground">
            {course.hasThumbnail
              ? t("coursesManager.thumbnail.description")
              : t("coursesManager.thumbnail.none")}
          </p>
          <p className="mt-1 text-caption text-muted-foreground">
            {t("coursesManager.thumbnail.hint", { maxSize: maxLabel })}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            else event.target.value = "";
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="size-3.5" aria-hidden="true" />
          )}
          <span>
            {uploading
              ? t("coursesManager.thumbnail.uploading")
              : course.hasThumbnail
                ? t("coursesManager.thumbnail.replace")
                : t("coursesManager.thumbnail.upload")}
          </span>
        </Button>
        {course.hasThumbnail ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-destructive hover:bg-destructive-soft hover:text-destructive"
            disabled={uploading}
            onClick={() => onRemove(course)}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            <span>{t("coursesManager.thumbnail.remove")}</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main manager                                                               */
/* -------------------------------------------------------------------------- */

const SECTION_ORDER: Array<{ key: keyof LessonSections; shortKey: string; fullKey: string }> = [
  {
    key: "vocabulary",
    shortKey: "coursesManager.sections.vocabulary",
    fullKey: "lessons.form.sections.vocabulary",
  },
  {
    key: "vocabTest",
    shortKey: "coursesManager.sections.vocabTest",
    fullKey: "lessons.form.sections.vocabTest",
  },
  {
    key: "video",
    shortKey: "coursesManager.sections.video",
    fullKey: "lessons.form.sections.video",
  },
  { key: "quiz", shortKey: "coursesManager.sections.quiz", fullKey: "lessons.form.sections.quiz" },
  { key: "exam", shortKey: "coursesManager.sections.exam", fullKey: "lessons.form.sections.exam" },
];

function AdminCoursesManager({
  courses,
  units,
  lessons,
  thumbnailMaxBytes,
}: AdminCoursesManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();

  const [courseDialog, setCourseDialog] = React.useState<CourseDialogState>({
    open: false,
    course: null,
  });
  const [unitDialog, setUnitDialog] = React.useState<UnitDialogState>({
    open: false,
    courseId: "",
    unit: null,
  });
  const [multiUploadDialog, setMultiUploadDialog] = React.useState<{
    open: boolean;
    courseId: string;
    unitId: string;
    unitTitle: string;
    nextLessonOrder: number;
  }>({
    open: false,
    courseId: "",
    unitId: "",
    unitTitle: "",
    nextLessonOrder: 1,
  });
  const [deleteTarget, setDeleteTarget] = React.useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [expandedCourseId, setExpandedCourseId] = React.useState<string | null>(
    courses[0]?.id ?? null,
  );
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const effectiveExpandedId =
    expandedCourseId && courses.some((course) => course.id === expandedCourseId)
      ? expandedCourseId
      : (courses[0]?.id ?? null);

  const lessonsByCourse = React.useMemo(() => {
    const map = new Map<string, AdminLesson[]>();
    for (const lesson of lessons) {
      const list = map.get(lesson.courseId) ?? [];
      list.push(lesson);
      map.set(lesson.courseId, list);
    }
    for (const [courseId, list] of map) {
      map.set(courseId, sortLessons(list));
    }
    return map;
  }, [lessons]);

  const unitsByCourse = React.useMemo(() => {
    const map = new Map<string, AdminUnit[]>();
    for (const unit of units) {
      const list = map.get(unit.courseId) ?? [];
      list.push(unit);
      map.set(unit.courseId, list);
    }
    for (const [courseId, list] of map) {
      map.set(courseId, sortUnits(list));
    }
    return map;
  }, [units]);

  const stats = React.useMemo(
    () => ({
      courses: courses.length,
      publishedCourses: courses.filter((course) => course.isPublished).length,
      units: units.length,
      lessons: lessons.length,
      freeLessons: lessons.filter((lesson) => lesson.isFree).length,
    }),
    [courses, units, lessons],
  );

  const runMutation = React.useCallback(
    async (key: string, action: () => Promise<SimpleResult>, successMessage: string) => {
      if (busyKey) return false;
      setBusyKey(key);
      try {
        const result = await action();
        if (!result.ok) {
          toast.error(t(mutationErrorKey(result.error) as never));
          return false;
        }
        toast.success(successMessage);
        router.refresh();
        return true;
      } catch (error) {
        unstable_rethrow(error);
        toast.error(t("errors.unexpected"));
        return false;
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, router, t],
  );

  /* ------------------------------ reordering ------------------------------ */

  const moveCourse = (course: AdminCourse, delta: number) => {
    const index = courses.findIndex((item) => item.id === course.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= courses.length) return;
    const next = [...courses];
    [next[index], next[target]] = [next[target], next[index]];
    void runMutation(
      `course:${course.id}:reorder`,
      () => reorderCoursesAction(next.map((item) => item.id)),
      t("coursesManager.reordered"),
    );
  };

  const moveUnit = (courseId: string, unitList: AdminUnit[], unit: AdminUnit, delta: number) => {
    const index = unitList.findIndex((item) => item.id === unit.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= unitList.length) return;
    const next = [...unitList];
    [next[index], next[target]] = [next[target], next[index]];
    void runMutation(
      `unit:${unit.id}:reorder`,
      () => reorderUnitsAction(courseId, next.map((item) => item.id)),
      t("coursesManager.reordered"),
    );
  };

  const moveLesson = (
    courseId: string,
    groupLessons: AdminLesson[],
    lesson: AdminLesson,
    delta: number,
  ) => {
    const index = groupLessons.findIndex((item) => item.id === lesson.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= groupLessons.length) return;
    const other = groupLessons[target];
    const courseLessons = lessonsByCourse.get(courseId) ?? [];
    const ids = courseLessons.map((item) => item.id);
    const currentPos = ids.indexOf(lesson.id);
    const otherPos = ids.indexOf(other.id);
    if (currentPos < 0 || otherPos < 0) return;
    [ids[currentPos], ids[otherPos]] = [ids[otherPos], ids[currentPos]];
    void runMutation(
      `lesson:${lesson.id}:move`,
      () => reorderLessonsAction(courseId, ids),
      t("coursesManager.lessonReordered"),
    );
  };

  /* -------------------------------- toggles ------------------------------- */

  const toggleLessonPublish = (lesson: AdminLesson) => {
    if (!lesson.isPublished && !lesson.hasVideo) {
      toast.error(t("lessons.videoRequired"));
      return;
    }
    void runMutation(
      `lesson:${lesson.id}:publish`,
      () => setLessonPublicationAction(lesson.id, !lesson.isPublished),
      lesson.isPublished ? t("lessons.unpublishSuccess") : t("lessons.publishSuccess"),
    );
  };

  const toggleLessonAccess = (lesson: AdminLesson) => {
    void runMutation(
      `lesson:${lesson.id}:access`,
      () => setLessonAccessAction(lesson.id, !lesson.isFree),
      t("lessons.accessUpdated"),
    );
  };

  /* -------------------------------- deletion ------------------------------ */

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      let result: SimpleResult;
      let successMessage: string;
      switch (deleteTarget.kind) {
        case "course":
          result = await deleteCourseAction(deleteTarget.course.id);
          successMessage = t("courses.deleteSuccess");
          break;
        case "unit":
          result = await deleteUnitAction(deleteTarget.unit.id);
          successMessage = t("coursesManager.delete.unitSuccess");
          break;
        case "lesson":
          result = await deleteLessonAction(deleteTarget.lesson.id);
          successMessage = t("lessons.deleteSuccess");
          break;
        case "courseThumbnail":
          result = await removeCourseThumbnailAction(deleteTarget.course.id);
          successMessage = t("coursesManager.thumbnail.removed");
          break;
      }
      if (!result.ok) {
        toast.error(t(mutationErrorKey(result.error) as never));
        return;
      }
      toast.success(successMessage);
      setDeleteTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("errors.unexpected"));
    } finally {
      setDeleting(false);
    }
  };

  const deleteCopy = React.useMemo(() => {
    if (!deleteTarget) return null;
    switch (deleteTarget.kind) {
      case "course":
        return {
          title: t("courses.deleteConfirmTitle"),
          description: t("courses.deleteConfirmDescription"),
          name: deleteTarget.course.title,
        };
      case "unit":
        return {
          title: t("coursesManager.delete.unitTitle"),
          description: t("coursesManager.delete.unitDescription"),
          name: deleteTarget.unit.title,
        };
      case "lesson":
        return {
          title: t("lessons.deleteConfirmTitle"),
          description: t("lessons.deleteConfirmDescription"),
          name: deleteTarget.lesson.title,
        };
      case "courseThumbnail":
        return {
          title: t("coursesManager.thumbnail.removeTitle"),
          description: t("coursesManager.thumbnail.removeDescription"),
          name: deleteTarget.course.title,
        };
    }
  }, [deleteTarget, t]);

  /* --------------------------------- render ------------------------------- */

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-label={t("coursesManager.statsLabel")}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[
          {
            key: "courses",
            label: t("coursesManager.stats.courses"),
            value: stats.courses,
            hint: t("coursesManager.stats.publishedHint", { count: stats.publishedCourses }),
            icon: FolderOpen,
            tone: "bg-secondary text-primary",
          },
          {
            key: "units",
            label: t("coursesManager.stats.units"),
            value: stats.units,
            hint: t("coursesManager.stats.unitsHint"),
            icon: Layers,
            tone: "bg-secondary text-primary",
          },
          {
            key: "lessons",
            label: t("coursesManager.stats.lessons"),
            value: stats.lessons,
            hint: t("coursesManager.stats.lessonsHint"),
            icon: Film,
            tone: "bg-secondary text-primary",
          },
          {
            key: "free",
            label: t("coursesManager.stats.freeLessons"),
            value: stats.freeLessons,
            hint: t("coursesManager.stats.freeLessonsHint"),
            icon: Unlock,
            tone: "bg-success-soft text-success",
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.key} className="flex items-center justify-between gap-3 p-5">
              <div className="min-w-0">
                <p className="text-small font-medium text-muted-foreground">{stat.label}</p>
                <p className="mt-1.5 font-latin text-h2 font-semibold text-foreground">
                  {stat.value}
                </p>
                <p className="mt-1 text-caption text-muted-foreground">{stat.hint}</p>
              </div>
              <span
                aria-hidden="true"
                className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${stat.tone}`}
              >
                <Icon className="size-5" />
              </span>
            </Card>
          );
        })}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/lessons"
            className={buttonVariants({ variant: "outline" })}
          >
            <span>{t("coursesManager.lessonsIndex")}</span>
            <ArrowRight className="flip-in-rtl" aria-hidden="true" />
          </Link>
          <Link href="/admin/lessons/new" className={buttonVariants({ variant: "outline" })}>
            <Plus aria-hidden="true" />
            <span>{t("coursesManager.newLesson")}</span>
          </Link>
        </div>
        <Button
          type="button"
          onClick={() => setCourseDialog({ open: true, course: null })}
        >
          <Plus aria-hidden="true" />
          <span>{t("courses.createButton")}</span>
        </Button>
      </div>

      {courses.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <FolderOpen className="size-5" />
          </span>
          <h2 className="text-h3 font-semibold text-foreground">{t("courses.emptyTitle")}</h2>
          <p className="max-w-md text-small text-muted-foreground">{t("courses.emptyBody")}</p>
          <Button type="button" onClick={() => setCourseDialog({ open: true, course: null })}>
            <Plus aria-hidden="true" />
            <span>{t("courses.createButton")}</span>
          </Button>
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {courses.map((course, courseIndex) => {
            const expanded = effectiveExpandedId === course.id;
            const courseUnits = unitsByCourse.get(course.id) ?? [];
            const courseLessons = lessonsByCourse.get(course.id) ?? [];
            const unitIds = new Set(courseUnits.map((unit) => unit.id));
            const unassignedLessons = courseLessons.filter(
              (lesson) => !lesson.unitId || !unitIds.has(lesson.unitId),
            );
            const courseBusy = busyKey !== null;
            const movingCourse = busyKey?.startsWith("course:") && busyKey.endsWith(":reorder");

            return (
              <Card key={course.id} className="overflow-hidden p-0">
                <div className="flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex min-w-0 items-start gap-4">
                    <span className="relative block h-20 w-32 shrink-0 overflow-hidden rounded-lg border border-border bg-background">
                      {course.hasThumbnail ? (
                        <Image
                          src={`/api/courses/${encodeURIComponent(course.id)}/thumbnail?v=${encodeURIComponent(course.updatedAt)}`}
                          alt={t("coursesManager.course.thumbnailAlt", { title: course.title })}
                          width={256}
                          height={160}
                          unoptimized
                          className="size-full object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex size-full items-center justify-center text-muted-foreground"
                        >
                          <FolderOpen className="size-6" />
                        </span>
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-h3 font-semibold text-foreground">{course.title}</h2>
                        <Badge variant={course.isPublished ? "default" : "outline"}>
                          {course.isPublished
                            ? t("courses.publishedLabel")
                            : t("courses.draftLabel")}
                        </Badge>
                        <Badge variant="secondary">
                          {t(`courses.languages.${course.language}` as never)}
                        </Badge>
                      </div>
                      {course.description ? (
                        <p className="mt-1 line-clamp-2 max-w-2xl text-small text-muted-foreground">
                          {course.description}
                        </p>
                      ) : null}
                      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
                        <span>
                          {t("coursesManager.course.unitsCount", { count: courseUnits.length })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t("coursesManager.course.lessonsPublished", {
                            published: course.publishedLessonCount,
                            total: course.lessonCount,
                          })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{t("coursesManager.course.order", { order: course.sortOrder })}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 xl:justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={courseBusy || courseIndex === 0}
                      aria-label={t("coursesManager.actions.moveUp")}
                      title={t("coursesManager.actions.moveUp")}
                      onClick={() => moveCourse(course, -1)}
                    >
                      {movingCourse && busyKey === `course:${course.id}:reorder` ? (
                        <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ChevronUp className="size-3.5" aria-hidden="true" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={courseBusy || courseIndex === courses.length - 1}
                      aria-label={t("coursesManager.actions.moveDown")}
                      title={t("coursesManager.actions.moveDown")}
                      onClick={() => moveCourse(course, 1)}
                    >
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant={expanded ? "secondary" : "outline"}
                      size="sm"
                      aria-expanded={expanded}
                      onClick={() =>
                        setExpandedCourseId(expanded ? null : course.id)
                      }
                    >
                      {expanded ? (
                        <ChevronUp className="size-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="size-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {expanded
                          ? t("coursesManager.course.collapse")
                          : t("coursesManager.course.manage")}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCourseDialog({ open: true, course })}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                      <span>{t("courses.edit")}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                      onClick={() => setDeleteTarget({ kind: "course", course })}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      <span>{t("courses.delete")}</span>
                    </Button>
                  </div>
                </div>

                {expanded ? (
                  <div className="flex flex-col gap-5 border-t border-border bg-background/60 p-4 sm:p-5">
                    <CourseThumbnailPanel
                      course={course}
                      maxBytes={thumbnailMaxBytes}
                      onRemove={(target) =>
                        setDeleteTarget({ kind: "courseThumbnail", course: target })
                      }
                    />

                    <section
                      aria-label={t("coursesManager.units.title")}
                      className="flex flex-col gap-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-body font-semibold text-foreground">
                            {t("coursesManager.units.title")}{" "}
                            <span className="font-latin text-muted-foreground">
                              ({courseUnits.length})
                            </span>
                          </h3>
                          <p className="mt-0.5 text-caption text-muted-foreground">
                            {t("coursesManager.units.description")}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setUnitDialog({ open: true, courseId: course.id, unit: null })
                          }
                        >
                          <Plus className="size-3.5" aria-hidden="true" />
                          <span>{t("coursesManager.units.add")}</span>
                        </Button>
                      </div>

                      {courseUnits.length === 0 && unassignedLessons.length === 0 ? (
                        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border bg-surface p-6 text-center">
                          <p className="text-small text-muted-foreground">
                            {t("coursesManager.course.noContent")}
                          </p>
                          <div className="flex flex-wrap justify-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setUnitDialog({ open: true, courseId: course.id, unit: null })
                              }
                            >
                              <Plus className="size-3.5" aria-hidden="true" />
                              <span>{t("coursesManager.units.add")}</span>
                            </Button>
                            <Link
                              href={`/admin/lessons/new?course=${encodeURIComponent(course.id)}`}
                              className={buttonVariants({ variant: "outline", size: "sm" })}
                            >
                              <Plus className="size-3.5" aria-hidden="true" />
                              <span>{t("coursesManager.units.addLesson")}</span>
                            </Link>
                          </div>
                        </div>
                      ) : null}

                      {courseUnits.length > 0 && unassignedLessons.length > 0 ? (
                        <p className="text-caption text-muted-foreground">
                          {t("coursesManager.units.empty")}
                        </p>
                      ) : null}

                      {courseUnits.map((unit, unitIndex) => {
                        const unitLessons = courseLessons.filter(
                          (lesson) => lesson.unitId === unit.id,
                        );

                        return (
                          <div
                            key={unit.id}
                            className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-small font-semibold text-foreground">
                                    {unit.title}
                                  </h4>
                                  <Badge variant={unit.isPublished ? "default" : "outline"}>
                                    {unit.isPublished
                                      ? t("coursesManager.units.published")
                                      : t("coursesManager.units.draft")}
                                  </Badge>
                                  <span className="text-caption text-muted-foreground">
                                    {t("coursesManager.units.lessonsCount", {
                                      count: unitLessons.length,
                                    })}
                                  </span>
                                </div>
                                {unit.description ? (
                                  <p className="mt-1 line-clamp-2 text-caption text-muted-foreground">
                                    {unit.description}
                                  </p>
                                ) : null}
                              </div>
                              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                <Link
                                  href={`/admin/lessons/new?course=${encodeURIComponent(course.id)}&unit=${encodeURIComponent(unit.id)}`}
                                  className={buttonVariants({ variant: "outline", size: "sm" })}
                                >
                                  <Plus className="size-3.5" aria-hidden="true" />
                                  <span>{t("coursesManager.units.addLesson")}</span>
                                </Link>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={courseBusy}
                                  onClick={() =>
                                    setMultiUploadDialog({
                                      open: true,
                                      courseId: course.id,
                                      unitId: unit.id,
                                      unitTitle: unit.title,
                                      nextLessonOrder: unitLessons.length + 1,
                                    })
                                  }
                                >
                                  <Upload className="size-3.5" aria-hidden="true" />
                                  <span>Upload Videos</span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={courseBusy || unitIndex === 0}
                                  aria-label={t("coursesManager.actions.moveUp")}
                                  title={t("coursesManager.actions.moveUp")}
                                  onClick={() => moveUnit(course.id, courseUnits, unit, -1)}
                                >
                                  {busyKey === `unit:${unit.id}:reorder` ? (
                                    <LoaderCircle
                                      className="size-3.5 animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <ChevronUp className="size-3.5" aria-hidden="true" />
                                  )}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={courseBusy || unitIndex === courseUnits.length - 1}
                                  aria-label={t("coursesManager.actions.moveDown")}
                                  title={t("coursesManager.actions.moveDown")}
                                  onClick={() => moveUnit(course.id, courseUnits, unit, 1)}
                                >
                                  <ChevronDown className="size-3.5" aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setUnitDialog({
                                      open: true,
                                      courseId: course.id,
                                      unit,
                                    })
                                  }
                                >
                                  <Pencil className="size-3.5" aria-hidden="true" />
                                  <span>{t("courses.edit")}</span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                                  disabled={courseBusy}
                                  onClick={() => setDeleteTarget({ kind: "unit", unit })}
                                >
                                  <Trash2 className="size-3.5" aria-hidden="true" />
                                  <span>{t("courses.delete")}</span>
                                </Button>
                              </div>
                            </div>

                            {unitLessons.length === 0 ? (
                              <p className="rounded-md border border-dashed border-border bg-background p-3 text-caption text-muted-foreground">
                                {t("coursesManager.units.noLessons")}
                              </p>
                            ) : (
                              <div className="flex flex-col gap-2">
                                {unitLessons.map((lesson, lessonIndex) => (
                                  <LessonRow
                                    key={lesson.id}
                                    lesson={lesson}
                                    index={lessonIndex}
                                    count={unitLessons.length}
                                    busyKey={busyKey}
                                    anyBusy={courseBusy}
                                    onMove={(delta) =>
                                      moveLesson(course.id, unitLessons, lesson, delta)
                                    }
                                    onTogglePublish={() => toggleLessonPublish(lesson)}
                                    onToggleAccess={() => toggleLessonAccess(lesson)}
                                    onDelete={() => setDeleteTarget({ kind: "lesson", lesson })}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {unassignedLessons.length > 0 ? (
                        <div className="flex flex-col gap-3 rounded-lg border border-dashed border-border bg-surface p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h4 className="text-small font-semibold text-foreground">
                                {t("coursesManager.units.noneTitle")}{" "}
                                <span className="font-latin text-muted-foreground">
                                  ({unassignedLessons.length})
                                </span>
                              </h4>
                              <p className="mt-0.5 text-caption text-muted-foreground">
                                {t("coursesManager.units.noneDescription")}
                              </p>
                            </div>
                            <Link
                              href={`/admin/lessons/new?course=${encodeURIComponent(course.id)}`}
                              className={buttonVariants({ variant: "outline", size: "sm" })}
                            >
                              <Plus className="size-3.5" aria-hidden="true" />
                              <span>{t("coursesManager.units.addLesson")}</span>
                            </Link>
                          </div>
                          <div className="flex flex-col gap-2">
                            {unassignedLessons.map((lesson, lessonIndex) => (
                              <LessonRow
                                key={lesson.id}
                                lesson={lesson}
                                index={lessonIndex}
                                count={unassignedLessons.length}
                                busyKey={busyKey}
                                anyBusy={courseBusy}
                                onMove={(delta) =>
                                  moveLesson(course.id, unassignedLessons, lesson, delta)
                                }
                                onTogglePublish={() => toggleLessonPublish(lesson)}
                                onToggleAccess={() => toggleLessonAccess(lesson)}
                                onDelete={() => setDeleteTarget({ kind: "lesson", lesson })}
                              />
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </section>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      {/* Course dialog */}
      <Dialog
        open={courseDialog.open}
        onOpenChange={(open) => {
          if (!open) setCourseDialog({ open: false, course: null });
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {courseDialog.course ? t("courses.editTitle") : t("courses.createTitle")}
            </DialogTitle>
            <DialogDescription>
              {courseDialog.course
                ? t("courses.editDescription")
                : t("courses.createDescription")}
            </DialogDescription>
          </DialogHeader>
          {courseDialog.open ? (
            <CourseForm
              key={courseDialog.course?.id ?? "new-course"}
              course={courseDialog.course}
              thumbnailMaxBytes={thumbnailMaxBytes}
              onDone={(createdId) => {
                const previous = courseDialog.course;
                setCourseDialog({ open: false, course: null });
                if (createdId) setExpandedCourseId(createdId);
                else if (previous) setExpandedCourseId(previous.id);
              }}
              onError={(code) => toast.error(t(mutationErrorKey(code) as never))}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Unit dialog */}
      <Dialog
        open={unitDialog.open}
        onOpenChange={(open) => {
          if (!open) setUnitDialog({ open: false, courseId: "", unit: null });
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {unitDialog.unit
                ? t("coursesManager.unitForm.editTitle")
                : t("coursesManager.unitForm.createTitle")}
            </DialogTitle>
            <DialogDescription>
              {unitDialog.unit
                ? t("coursesManager.unitForm.editDescription")
                : t("coursesManager.unitForm.createDescription")}
            </DialogDescription>
          </DialogHeader>
          {unitDialog.open ? (
            <UnitForm
              key={unitDialog.unit?.id ?? `new-unit-${unitDialog.courseId}`}
              courseId={unitDialog.courseId}
              unit={unitDialog.unit}
              nextOrder={(unitsByCourse.get(unitDialog.courseId)?.length ?? 0) + 1}
              thumbnailMaxBytes={thumbnailMaxBytes}
              onDone={() => setUnitDialog({ open: false, courseId: "", unit: null })}
              onError={(code) => toast.error(t(mutationErrorKey(code) as never))}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteCopy?.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteCopy?.description}
              {deleteCopy?.name ? (
                <span className="mt-2 block font-semibold break-words text-foreground">
                  {deleteCopy.name}
                </span>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("courses.cancel")}</AlertDialogCancel>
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
                <span>{deleting ? t("courses.deleting") : t("courses.delete")}</span>
              </button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AdminMultiVideoUploadDialog
        open={multiUploadDialog.open}
        onOpenChange={(open) => setMultiUploadDialog((prev) => ({ ...prev, open }))}
        courseId={multiUploadDialog.courseId}
        unitId={multiUploadDialog.unitId}
        unitTitle={multiUploadDialog.unitTitle}
        nextLessonOrder={multiUploadDialog.nextLessonOrder}
        onUploaded={() => router.refresh()}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Lesson row                                                                 */
/* -------------------------------------------------------------------------- */

type LessonRowProps = {
  lesson: AdminLesson;
  index: number;
  count: number;
  busyKey: string | null;
  anyBusy: boolean;
  onMove: (delta: number) => void;
  onTogglePublish: () => void;
  onToggleAccess: () => void;
  onDelete: () => void;
};

function LessonRow({
  lesson,
  index,
  count,
  busyKey,
  anyBusy,
  onMove,
  onTogglePublish,
  onToggleAccess,
  onDelete,
}: LessonRowProps) {
  const t = useTranslations("Admin");
  const moving = busyKey === `lesson:${lesson.id}:move`;
  const publishing = busyKey === `lesson:${lesson.id}:publish`;
  const togglingAccess = busyKey === `lesson:${lesson.id}:access`;
  const publishBlocked = !lesson.isPublished && !lesson.hasVideo;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-background p-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface font-latin text-caption font-semibold text-muted-foreground"
        >
          {lesson.lessonOrder}
        </span>
        <div className="min-w-0">
          <Link
            href={`/admin/lessons/${lesson.id}`}
            className="text-small font-semibold text-foreground hover:text-primary"
          >
            {lesson.title}
          </Link>
          {lesson.description ? (
            <p className="mt-0.5 line-clamp-1 text-caption text-muted-foreground">
              {lesson.description}
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge variant={lesson.isPublished ? "default" : "outline"}>
              {lesson.isPublished
                ? t("lessons.publication.published")
                : t("lessons.publication.draft")}
            </Badge>
            <Badge variant={lesson.isFree ? "success" : "secondary"}>
              {lesson.isFree ? t("lessons.access.free") : t("lessons.access.locked")}
            </Badge>
            <Badge variant={lesson.hasVideo ? "success" : "warning"}>
              {lesson.hasVideo ? t("lessons.videoReady") : t("lessons.videoMissing")}
            </Badge>
            {lesson.durationSeconds ? (
              <span className="text-caption text-muted-foreground">
                {formatDuration(lesson.durationSeconds)}
              </span>
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {SECTION_ORDER.map((section) => {
              const enabled = lesson.sections[section.key];
              const fullLabel = t(section.fullKey as never);
              return (
                <span
                  key={section.key}
                  title={
                    enabled
                      ? t("coursesManager.sections.enabled", { section: fullLabel })
                      : t("coursesManager.sections.disabled", { section: fullLabel })
                  }
                  className={cn(
                    "inline-flex items-center rounded-md border px-1.5 py-0.5 text-caption font-medium",
                    enabled
                      ? "border-primary/20 bg-secondary text-primary"
                      : "border-border bg-surface text-muted-foreground line-through",
                  )}
                >
                  {t(section.shortKey as never)}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={anyBusy || index === 0}
          aria-label={t("coursesManager.actions.moveUp")}
          title={t("coursesManager.actions.moveUp")}
          onClick={() => onMove(-1)}
        >
          {moving ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <ChevronUp className="size-3.5" aria-hidden="true" />
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={anyBusy || index === count - 1}
          aria-label={t("coursesManager.actions.moveDown")}
          title={t("coursesManager.actions.moveDown")}
          onClick={() => onMove(1)}
        >
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={anyBusy || publishing}
          title={publishBlocked ? t("lessons.videoRequired") : undefined}
          onClick={onTogglePublish}
        >
          {publishing ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : lesson.isPublished ? (
            <EyeOff className="size-3.5" aria-hidden="true" />
          ) : (
            <Eye className="size-3.5" aria-hidden="true" />
          )}
          <span>
            {lesson.isPublished ? t("lessons.unpublish") : t("lessons.publish")}
          </span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={anyBusy || togglingAccess}
          onClick={onToggleAccess}
        >
          {togglingAccess ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : lesson.isFree ? (
            <Lock className="size-3.5" aria-hidden="true" />
          ) : (
            <Unlock className="size-3.5" aria-hidden="true" />
          )}
          <span>{lesson.isFree ? t("lessons.makeLocked") : t("lessons.makeFree")}</span>
        </Button>
        <Link
          href={`/admin/lessons/${lesson.id}`}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          <span>{t("courses.edit")}</span>
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive hover:bg-destructive-soft hover:text-destructive"
          disabled={anyBusy}
          onClick={onDelete}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span>{t("courses.delete")}</span>
        </Button>
      </div>
    </div>
  );
}

export { AdminCoursesManager };
