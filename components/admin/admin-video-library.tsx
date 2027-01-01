"use client";

import * as React from "react";
import {
  ArrowUpRight,
  CircleAlert,
  Clock3,
  Copy,
  Eye,
  Film,
  LoaderCircle,
  Lock,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  Upload,
  UsersRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import { AdminMediaUploader } from "@/components/admin/admin-media-uploader";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import {
  duplicateLessonAction,
  removeLessonVideoAction,
  setLessonAccessAction,
} from "@/app/actions/admin";
import type { AdminLesson } from "@/lib/data/academy";
import { formatBytes, formatDateTime, formatDuration } from "@/lib/format";

const ERROR_KEYS = {
  unauthorized: "lessons.errors.unauthorized",
  notFound: "lessons.errors.notFound",
  validation: "lessons.errors.validation",
  courseNotFound: "lessons.errors.courseNotFound",
  videoRequired: "lessons.errors.videoRequired",
  hasLessons: "lessons.errors.videoRequired",
  invalidState: "lessons.errors.invalidState",
  storageError: "lessons.errors.storageError",
  unexpected: "lessons.errors.unexpected",
} as const;

function errorMessageKey(code: string) {
  return ERROR_KEYS[code as keyof typeof ERROR_KEYS] ?? ERROR_KEYS.unexpected;
}

type AdminVideoLibraryProps = {
  locale: string;
  lessons: AdminLesson[];
  maxVideoBytes: number;
};

function AdminVideoLibrary({ locale, lessons, maxVideoBytes }: AdminVideoLibraryProps) {
  const t = useTranslations("Admin");
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [courseFilter, setCourseFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"all" | "ready" | "missing">("all");
  const [uploadingId, setUploadingId] = React.useState<string | null>(null);
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = React.useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = React.useState<AdminLesson | null>(null);
  const [removing, setRemoving] = React.useState(false);

  const courses = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const lesson of lessons) map.set(lesson.courseId, lesson.courseTitle);
    return [...map.entries()].map(([id, title]) => ({ id, title }));
  }, [lessons]);

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return lessons.filter((lesson) => {
      if (courseFilter && lesson.courseId !== courseFilter) return false;
      if (statusFilter === "ready" && !lesson.hasVideo) return false;
      if (statusFilter === "missing" && lesson.hasVideo) return false;
      if (needle) {
        const haystack = `${lesson.title} ${lesson.description} ${lesson.courseTitle}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [lessons, query, courseFilter, statusFilter]);

  const toggleAccess = async (lesson: AdminLesson) => {
    if (pendingId) return;
    setPendingId(lesson.id);
    try {
      const result = await setLessonAccessAction(lesson.id, !lesson.isFree);
      if (!result.ok) {
        toast.error(t(errorMessageKey(result.error) as never));
        return;
      }
      toast.success(t(lesson.isFree ? "videos.lockedSuccess" : "videos.freeSuccess"));
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("lessons.errors.unexpected"));
    } finally {
      setPendingId(null);
    }
  };

  const handleDuplicate = async (lesson: AdminLesson) => {
    if (duplicatingId) return;
    setDuplicatingId(lesson.id);
    try {
      const result = await duplicateLessonAction(lesson.id, locale);
      if (!result.ok) {
        toast.error(t(errorMessageKey(result.error) as never));
        return;
      }
      toast.success(t("videos.duplicateSuccess"));
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("lessons.errors.unexpected"));
    } finally {
      setDuplicatingId(null);
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget || removing) return;
    setRemoving(true);
    try {
      const result = await removeLessonVideoAction(removeTarget.id);
      if (!result.ok) {
        toast.error(t(errorMessageKey(result.error) as never));
        return;
      }
      toast.success(t("videos.removedSuccess"));
      setRemoveTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("lessons.errors.unexpected"));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-5">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
          <div className="flex flex-col gap-2">
            <Label htmlFor="video-search">{t("videos.searchLabel")}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="video-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("videos.searchPlaceholder")}
                className="ps-10"
                maxLength={120}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="video-course">{t("videos.courseFilterLabel")}</Label>
            <select
              id="video-course"
              value={courseFilter}
              onChange={(event) => setCourseFilter(event.target.value)}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
            >
              <option value="">{t("videos.allCourses")}</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="video-status">{t("videos.statusFilterLabel")}</Label>
            <select
              id="video-status"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as "all" | "ready" | "missing")
              }
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
            >
              <option value="all">{t("videos.allStatuses")}</option>
              <option value="ready">{t("videos.statusReady")}</option>
              <option value="missing">{t("videos.statusMissing")}</option>
            </select>
          </div>
        </div>
        <p className="mt-3 text-caption text-muted-foreground" role="status">
          {t("videos.resultsCount", { count: filtered.length })}
        </p>
      </Card>

      {lessons.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <Film className="size-5" />
          </span>
          <h2 className="text-h3 font-semibold text-foreground">{t("videos.emptyTitle")}</h2>
          <p className="max-w-md text-small text-muted-foreground">{t("videos.emptyBody")}</p>
          <Link href="/admin/courses" className={buttonVariants({})}>
            {t("videos.goToCourses")}
          </Link>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <CircleAlert className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-small text-muted-foreground">{t("videos.noResults")}</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {filtered.map((lesson) => {
            const isUploading = uploadingId === lesson.id;
            const isPending = pendingId === lesson.id;
            const isDuplicating = duplicatingId === lesson.id;
            const thumbnailUrl = lesson.hasThumbnail
              ? `/api/lessons/${encodeURIComponent(lesson.id)}/thumbnail?v=${encodeURIComponent(lesson.updatedAt)}`
              : null;

            return (
              <li key={lesson.id}>
                <Card className="p-5">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                    <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg border border-border bg-primary lg:w-56">
                      {thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumbnailUrl}
                          alt=""
                          className="size-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="flex size-full items-center justify-center bg-secondary text-primary"
                        >
                          <Film className="size-8" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/lessons/${lesson.id}`}
                          className="text-body-lg font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
                        >
                          {lesson.title}
                        </Link>
                        <Badge variant={lesson.isPublished ? "default" : "outline"}>
                          {lesson.isPublished
                            ? t("videos.published")
                            : t("videos.draft")}
                        </Badge>
                        <Badge variant={lesson.isFree ? "success" : "secondary"}>
                          {lesson.isFree ? t("videos.free") : t("videos.locked")}
                        </Badge>
                        <Badge variant={lesson.hasVideo ? "success" : "warning"}>
                          {lesson.hasVideo ? t("videos.videoReady") : t("videos.videoMissing")}
                        </Badge>
                      </div>
                      <p className="mt-1 text-caption text-muted-foreground">
                        {lesson.courseTitle} · #{lesson.lessonOrder}
                        {lesson.durationSeconds
                          ? ` · ${formatDuration(lesson.durationSeconds)}`
                          : ""}
                        {lesson.hasVideo && lesson.videoSizeBytes
                          ? ` · ${formatBytes(lesson.videoSizeBytes)}`
                          : ""}
                      </p>
                      {lesson.description ? (
                        <p className="mt-2 max-w-3xl text-small text-muted-foreground">
                          {lesson.description}
                        </p>
                      ) : null}
                      <p className="mt-2 text-caption text-muted-foreground">
                        {t("videos.updatedAt", { date: formatDateTime(lesson.updatedAt, locale) })}
                      </p>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant={isUploading ? "secondary" : "default"}
                          size="sm"
                          onClick={() => setUploadingId(isUploading ? null : lesson.id)}
                        >
                          {lesson.hasVideo ? (
                            <RefreshCw className="size-3.5" aria-hidden="true" />
                          ) : (
                            <Upload className="size-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {isUploading
                              ? t("videos.closeUploader")
                              : lesson.hasVideo
                                ? t("videos.replaceVideo")
                                : t("videos.uploadVideo")}
                          </span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPending}
                          onClick={() => void toggleAccess(lesson)}
                        >
                          {lesson.isFree ? (
                            <Lock className="size-3.5" aria-hidden="true" />
                          ) : (
                            <Unlock className="size-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {lesson.isFree ? t("videos.lockLesson") : t("videos.makeFree")}
                          </span>
                        </Button>
                        {lesson.hasVideo ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                            onClick={() => setRemoveTarget(lesson)}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            <span>{t("videos.removeVideo")}</span>
                          </Button>
                        ) : null}
                        <Link
                          href={`/admin/lessons/${lesson.id}`}
                          className={buttonVariants({ variant: "ghost", size: "sm" })}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          <span>{t("videos.editLesson")}</span>
                        </Link>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={duplicatingId !== null}
                          onClick={() => void handleDuplicate(lesson)}
                        >
                          {isDuplicating ? (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Copy className="size-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {isDuplicating ? t("videos.duplicating") : t("videos.duplicate")}
                          </span>
                        </Button>
                        <Link
                          href={`/courses/${lesson.id}`}
                          className={buttonVariants({ variant: "ghost", size: "sm" })}
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          <span>{t("videos.preview")}</span>
                          <ArrowUpRight className="flip-in-rtl size-3.5" aria-hidden="true" />
                        </Link>
                      </div>

                      {isUploading ? (
                        <div className="mt-4 rounded-lg border border-border bg-background p-4">
                          <AdminMediaUploader
                            kind="video"
                            lessonId={lesson.id}
                            hasCurrent={lesson.hasVideo}
                            currentName={lesson.videoOriginalName}
                            currentSizeBytes={lesson.videoSizeBytes}
                            maxBytes={maxVideoBytes}
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("videos.removeConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("videos.removeConfirmDescription")}
              {removeTarget ? (
                <span className="mt-2 block font-semibold text-foreground">
                  {removeTarget.title}
                </span>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              asChild
              className={buttonVariants({ variant: "destructive" })}
              onClick={(event) => {
                event.preventDefault();
                void confirmRemove();
              }}
            >
              <button type="button" disabled={removing}>
                <Trash2 className="size-4" aria-hidden="true" />
                <span>
                  {removing ? t("common.deleting") : t("videos.removeVideo")}
                </span>
              </button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export { AdminVideoLibrary };
