"use client";

import * as React from "react";
import { CircleAlert, Layers, LoaderCircle, Save, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import { createLessonAction, updateLessonAction } from "@/app/actions/admin";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import type { LessonSections } from "@/lib/data/academy";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

type LessonErrorCode =
  | "unauthorized"
  | "notFound"
  | "validation"
  | "courseNotFound"
  | "videoRequired"
  | "hasLessons"
  | "invalidState"
  | "storageError"
  | "unexpected";

const ERROR_KEYS: Record<LessonErrorCode, string> = {
  unauthorized: "errors.unauthorized",
  notFound: "errors.notFound",
  validation: "errors.validation",
  courseNotFound: "errors.courseNotFound",
  videoRequired: "errors.videoRequired",
  hasLessons: "errors.videoRequired",
  invalidState: "errors.invalidState",
  storageError: "errors.storageError",
  unexpected: "errors.unexpected",
};

type CourseOption = { id: string; title: string };
type UnitOption = { id: string; courseId: string; title: string };

const DEFAULT_SECTIONS: LessonSections = {
  vocabulary: true,
  vocabTest: true,
  video: true,
  quiz: true,
  exam: true,
};

const SECTION_KEYS: Array<{ key: keyof LessonSections; label: string; hint: string }> = [
  { key: "vocabulary", label: "form.sections.vocabulary", hint: "form.sections.vocabularyHint" },
  { key: "vocabTest", label: "form.sections.vocabTest", hint: "form.sections.vocabTestHint" },
  { key: "video", label: "form.sections.video", hint: "form.sections.videoHint" },
  { key: "quiz", label: "form.sections.quiz", hint: "form.sections.quizHint" },
  { key: "exam", label: "form.sections.exam", hint: "form.sections.examHint" },
];

type AdminLessonFormProps = {
  mode: "create" | "edit";
  courses: CourseOption[];
  units?: UnitOption[];
  lessonId?: string;
  initial?: {
    title: string;
    description: string;
    courseId: string;
    unitId?: string | null;
    lessonOrder: number;
    durationSeconds: number | null;
    isFree: boolean;
    isPublished: boolean;
    hasVideo: boolean;
    sections?: LessonSections;
  };
  defaultCourseId?: string;
  defaultOrder?: number;
  defaultUnitId?: string;
};

function AdminLessonForm({
  mode,
  courses,
  units = [],
  lessonId,
  initial,
  defaultCourseId,
  defaultOrder = 0,
  defaultUnitId = "",
}: AdminLessonFormProps) {
  const t = useTranslations("Admin.lessons");
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const [title, setTitle] = React.useState(initial?.title ?? "");
  const [description, setDescription] = React.useState(initial?.description ?? "");
  const [courseId, setCourseId] = React.useState(
    initial?.courseId ?? defaultCourseId ?? courses[0]?.id ?? "",
  );
  const [unitId, setUnitId] = React.useState(initial?.unitId ?? defaultUnitId);
  const [lessonOrder, setLessonOrder] = React.useState(
    String(initial?.lessonOrder ?? defaultOrder),
  );
  const [durationSeconds, setDurationSeconds] = React.useState(
    initial?.durationSeconds ? String(initial.durationSeconds) : "",
  );
  const [isFree, setIsFree] = React.useState(initial?.isFree ?? true);
  const [isPublished, setIsPublished] = React.useState(initial?.isPublished ?? false);
  const [sections, setSections] = React.useState<LessonSections>({
    ...DEFAULT_SECTIONS,
    ...(initial?.sections ?? {}),
  });
  const [errorCode, setErrorCode] = React.useState<LessonErrorCode | null>(null);

  const hasVideo = initial?.hasVideo ?? false;
  const canPublish = hasVideo;
  const effectivePublished = canPublish && isPublished;
  const parsedDuration = /^\d+$/.test(durationSeconds.trim())
    ? Number(durationSeconds.trim())
    : null;
  const courseUnits = units.filter((unit) => unit.courseId === courseId);
  const effectiveUnitId =
    unitId && courseUnits.some((unit) => unit.id === unitId) ? unitId : "";

  const handleCourseChange = (nextCourseId: string) => {
    setCourseId(nextCourseId);
    setUnitId("");
  };

  const toggleSection = (key: keyof LessonSections) => {
    setSections((current) => ({ ...current, [key]: !current[key] }));
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorCode(null);

    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    const order = /^\d+$/.test(lessonOrder.trim()) ? Number(lessonOrder.trim()) : -1;

    if (
      normalizedTitle.length < 2 ||
      normalizedTitle.length > 160 ||
      normalizedDescription.length > 5000 ||
      !courseId ||
      order < 0 ||
      order > 100000 ||
      (durationSeconds.trim() !== "" &&
        (parsedDuration === null || parsedDuration < 1 || parsedDuration > 86400))
    ) {
      setErrorCode("validation");
      return;
    }

    const payload = {
      title: normalizedTitle,
      description: normalizedDescription,
      courseId,
      unitId: effectiveUnitId || null,
      lessonOrder: order,
      durationSeconds: durationSeconds.trim() === "" ? null : parsedDuration,
      isFree,
      isPublished: mode === "create" ? false : effectivePublished,
      sections,
    };

    startTransition(async () => {
      try {
        if (mode === "create") {
          const result = await createLessonAction(payload);
          if (!result.ok) {
            setErrorCode(result.error as LessonErrorCode);
            return;
          }
          toast.success(t("form.created"));
          router.push(`/admin/lessons/${result.id}`);
          router.refresh();
        } else if (lessonId) {
          const result = await updateLessonAction(lessonId, payload);
          if (!result.ok) {
            setErrorCode(result.error as LessonErrorCode);
            return;
          }
          toast.success(t("form.saved"));
          router.refresh();
        }
      } catch (error) {
        unstable_rethrow(error);
        setErrorCode("unexpected");
      }
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      {errorCode ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-soft p-3 text-small text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t(ERROR_KEYS[errorCode] as never)}</span>
        </div>
      ) : null}

      <Card className="p-5 sm:p-6">
        <h2 className="text-h3 font-semibold text-foreground">{t("form.detailsTitle")}</h2>
        <div className="mt-5 grid gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="lesson-title">{t("form.titleLabel")}</Label>
            <Input
              id="lesson-title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t("form.titlePlaceholder")}
              maxLength={160}
              required
              disabled={pending}
              aria-invalid={errorCode === "validation" && title.trim().length < 2}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="lesson-description">{t("form.descriptionLabel")}</Label>
            <Textarea
              id="lesson-description"
              name="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t("form.descriptionPlaceholder")}
              maxLength={5000}
              rows={4}
              disabled={pending}
            />
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="lesson-course">{t("form.courseLabel")}</Label>
              <select
                id="lesson-course"
                name="courseId"
                value={courseId}
                onChange={(event) => handleCourseChange(event.target.value)}
                required
                disabled={pending}
                className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
              >
                <option value="" disabled>
                  {t("form.coursePlaceholder")}
                </option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="lesson-unit">{t("form.unitLabel")}</Label>
              <select
                id="lesson-unit"
                name="unitId"
                value={effectiveUnitId}
                onChange={(event) => setUnitId(event.target.value)}
                disabled={pending || courseUnits.length === 0}
                className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none disabled:opacity-60"
              >
                <option value="">{t("form.unitNone")}</option>
                {courseUnits.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.title}
                  </option>
                ))}
              </select>
              <p className="text-caption text-muted-foreground">{t("form.unitHint")}</p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="lesson-order">{t("form.orderLabel")}</Label>
              <Input
                id="lesson-order"
                name="lessonOrder"
                type="number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                value={lessonOrder}
                onChange={(event) => setLessonOrder(event.target.value)}
                required
                disabled={pending}
              />
              <p className="text-caption text-muted-foreground">{t("form.orderHint")}</p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="lesson-duration">{t("form.durationLabel")}</Label>
              <Input
                id="lesson-duration"
                name="durationSeconds"
                type="number"
                inputMode="numeric"
                min={1}
                max={86400}
                step={1}
                value={durationSeconds}
                onChange={(event) => setDurationSeconds(event.target.value)}
                disabled={pending}
              />
              <p className="text-caption text-muted-foreground">
                {t("form.durationHint")}
                {parsedDuration && parsedDuration >= 1 ? ` · ${formatDuration(parsedDuration)}` : ""}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
          >
            <Layers className="size-4.5" />
          </span>
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("form.structureLabel")}
            </h2>
            <p className="mt-0.5 text-caption text-muted-foreground">
              {t("form.structureHint")}
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {SECTION_KEYS.map((section) => {
            const enabled = sections[section.key];
            return (
              <label
                key={section.key}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors",
                  enabled ? "border-primary bg-secondary/40" : "border-border bg-background",
                )}
              >
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => toggleSection(section.key)}
                  disabled={pending}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block text-small font-semibold text-foreground">
                    {t(section.label as never)}
                  </span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">
                    {t(section.hint as never)}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <fieldset disabled={pending}>
            <legend className="text-h3 font-semibold text-foreground">
              {t("form.accessLabel")}
            </legend>
            <div className="mt-4 flex flex-col gap-3">
              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                  isFree ? "border-primary bg-secondary/50" : "border-border bg-background",
                )}
              >
                <input
                  type="radio"
                  name="access"
                  value="FREE"
                  checked={isFree}
                  onChange={() => setIsFree(true)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block text-small font-semibold text-foreground">
                    {t("form.accessFree")}
                  </span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">
                    {t("form.accessFreeHint")}
                  </span>
                </span>
              </label>
              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                  !isFree ? "border-primary bg-secondary/50" : "border-border bg-background",
                )}
              >
                <input
                  type="radio"
                  name="access"
                  value="LOCKED"
                  checked={!isFree}
                  onChange={() => setIsFree(false)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block text-small font-semibold text-foreground">
                    {t("form.accessLocked")}
                  </span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">
                    {t("form.accessLockedHint")}
                  </span>
                </span>
              </label>
            </div>
          </fieldset>
        </Card>

        <Card className="p-5 sm:p-6">
          <fieldset disabled={pending}>
            <legend className="text-h3 font-semibold text-foreground">
              {t("form.publicationLabel")}
            </legend>
            <div className="mt-4 flex flex-col gap-3">
              <label
                className={cn(
                  "flex items-start gap-3 rounded-lg border p-3 transition-colors",
                  canPublish ? "cursor-pointer" : "cursor-not-allowed opacity-60",
                  effectivePublished
                    ? "border-primary bg-secondary/50"
                    : "border-border bg-background",
                )}
              >
                <input
                  type="radio"
                  name="publication"
                  value="PUBLISHED"
                  checked={effectivePublished}
                  onChange={() => setIsPublished(true)}
                  disabled={!canPublish || mode === "create"}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block text-small font-semibold text-foreground">
                    {t("form.publishLabel")}
                  </span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">
                    {t("form.publishHint")}
                  </span>
                </span>
              </label>
              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                  !effectivePublished
                    ? "border-primary bg-secondary/50"
                    : "border-border bg-background",
                )}
              >
                <input
                  type="radio"
                  name="publication"
                  value="DRAFT"
                  checked={!effectivePublished}
                  onChange={() => setIsPublished(false)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="block text-small font-semibold text-foreground">
                    {t("form.draftLabel")}
                  </span>
                  <span className="mt-0.5 block text-caption text-muted-foreground">
                    {t("form.draftHint")}
                  </span>
                </span>
              </label>
            </div>
            {!canPublish ? (
              <p className="mt-3 rounded-md border border-warning/30 bg-warning-soft p-2.5 text-caption text-warning">
                {t("form.publishRequiresVideo")}
              </p>
            ) : null}
          </fieldset>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : mode === "create" ? (
            <Send aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          <span>
            {pending
              ? mode === "create"
                ? t("form.creating")
                : t("form.saving")
              : mode === "create"
                ? t("form.createSubmit")
                : t("form.save")}
          </span>
        </Button>
        <Link href="/admin/lessons" className={buttonVariants({ variant: "ghost" })}>
          {t("form.backToList")}
        </Link>
      </div>
    </form>
  );
}

export { AdminLessonForm };
export type { LessonErrorCode };
