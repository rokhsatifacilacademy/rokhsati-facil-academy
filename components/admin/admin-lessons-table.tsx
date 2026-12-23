"use client";

import * as React from "react";
import {
  CircleAlert,
  Eye,
  Film,
  Globe,
  GlobeLock,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import {
  deleteLessonAction,
  setLessonAccessAction,
  setLessonPublicationAction,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link, useRouter } from "@/i18n/navigation";
import type { AdminLesson } from "@/lib/data/academy";
import { formatDateTime, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

type RowAction = "publish" | "unpublish" | "access" | "delete";

const ERROR_KEYS = {
  unauthorized: "errors.unauthorized",
  notFound: "errors.notFound",
  validation: "errors.validation",
  courseNotFound: "errors.courseNotFound",
  videoRequired: "errors.videoRequired",
  invalidState: "errors.invalidState",
  storageError: "errors.storageError",
  unexpected: "errors.unexpected",
} as const;

type AdminLessonsTableProps = {
  locale: string;
  lessons: AdminLesson[];
  hasFilters: boolean;
};

function AdminLessonsTable({ locale, lessons, hasFilters }: AdminLessonsTableProps) {
  const t = useTranslations("Admin.lessons");
  const router = useRouter();
  const [pending, setPending] = React.useState<{ id: string; action: RowAction } | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<AdminLesson | null>(null);

  const runAction = React.useCallback(
    async (
      lesson: AdminLesson,
      action: RowAction,
      work: () => Promise<{ ok: true } | { ok: false, error: string }>,
      successKey: string,
    ) => {
      if (pending) return;
      setPending({ id: lesson.id, action });
      try {
        const result = await work();
        if (!result.ok) {
          const key = ERROR_KEYS[result.error as keyof typeof ERROR_KEYS] ?? ERROR_KEYS.unexpected;
          toast.error(t(key as never));
          return;
        }
        toast.success(t(successKey as never));
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        toast.error(t("errors.unexpected"));
      } finally {
        setPending(null);
      }
    },
    [pending, router, t],
  );

  const confirmDelete = React.useCallback(async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    await runAction(target, "delete", () => deleteLessonAction(target.id), "deleteSuccess");
    setDeleteTarget(null);
  }, [deleteTarget, runAction]);

  if (lessons.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
        <span
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
        >
          <Film className="size-5" />
        </span>
        <p className="max-w-md text-small text-muted-foreground">
          {hasFilters ? t("emptyFiltered") : t("empty")}
        </p>
        {!hasFilters ? (
          <Link href="/admin/lessons/new" className={buttonVariants({ size: "sm" })}>
            <Plus aria-hidden="true" />
            <span>{t("createButton")}</span>
          </Link>
        ) : null}
      </Card>
    );
  }

  return (
    <>
      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <Table className="min-w-[68rem]">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t("columns.lesson")}</TableHead>
                <TableHead scope="col">{t("columns.course")}</TableHead>
                <TableHead scope="col">{t("columns.video")}</TableHead>
                <TableHead scope="col">{t("columns.access")}</TableHead>
                <TableHead scope="col">{t("columns.status")}</TableHead>
                <TableHead scope="col">{t("columns.duration")}</TableHead>
                <TableHead scope="col">{t("columns.created")}</TableHead>
                <TableHead scope="col" className="text-end">
                  {t("columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lessons.map((lesson) => {
                const isPublishing =
                  pending?.id === lesson.id &&
                  (pending.action === "publish" || pending.action === "unpublish");
                const isAccess = pending?.id === lesson.id && pending.action === "access";
                const duration = formatDuration(lesson.durationSeconds);

                return (
                  <TableRow key={lesson.id}>
                    <TableCell className="max-w-[20rem] align-top whitespace-normal">
                      <div className="flex flex-col gap-1">
                        <Link
                          href={`/admin/lessons/${lesson.id}`}
                          className="text-small font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
                        >
                          {lesson.title}
                        </Link>
                        <p className="text-caption text-muted-foreground">
                          #{lesson.lessonOrder}
                          {lesson.description
                            ? ` · ${lesson.description.slice(0, 70)}${lesson.description.length > 70 ? "…" : ""}`
                            : ""}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="align-top text-small text-foreground">
                      {lesson.courseTitle}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col items-start gap-1.5">
                        <Badge variant={lesson.hasVideo ? "success" : "warning"}>
                          {lesson.hasVideo ? (
                            <Film className="size-3.5" aria-hidden="true" />
                          ) : (
                            <CircleAlert className="size-3.5" aria-hidden="true" />
                          )}
                          {lesson.hasVideo ? t("videoReady") : t("videoMissing")}
                        </Badge>
                        <Link
                          href={`/admin/lessons/${lesson.id}#video`}
                          className="inline-flex items-center gap-1 text-caption font-semibold text-primary underline-offset-4 hover:underline"
                        >
                          <Upload className="size-3.5" aria-hidden="true" />
                          {lesson.hasVideo ? t("replaceVideo") : t("uploadVideo")}
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={lesson.isFree ? "success" : "secondary"}>
                        {lesson.isFree ? (
                          <Unlock className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Lock className="size-3.5" aria-hidden="true" />
                        )}
                        {lesson.isFree ? t("access.free") : t("access.locked")}
                      </Badge>
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={lesson.isPublished ? "default" : "outline"}>
                        {lesson.isPublished ? t("publication.published") : t("publication.draft")}
                      </Badge>
                    </TableCell>
                    <TableCell className="align-top font-latin text-small text-foreground">
                      {duration || "—"}
                    </TableCell>
                    <TableCell className="align-top text-caption text-muted-foreground">
                      {formatDateTime(lesson.createdAt, locale)}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Link
                          href={`/admin/lessons/${lesson.id}`}
                          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          <span>{t("edit")}</span>
                        </Link>
                        <Link
                          href={`/courses/${lesson.id}`}
                          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
                          title={t("form.previewLesson")}
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          <span>{t("form.previewLesson")}</span>
                        </Link>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={Boolean(pending)}
                          onClick={() =>
                            runAction(
                              lesson,
                              "access",
                              () => setLessonAccessAction(lesson.id, !lesson.isFree),
                              "accessUpdated",
                            )
                          }
                        >
                          {isAccess ? (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : lesson.isFree ? (
                            <Lock className="size-3.5" aria-hidden="true" />
                          ) : (
                            <Unlock className="size-3.5" aria-hidden="true" />
                          )}
                          <span>{lesson.isFree ? t("makeLocked") : t("makeFree")}</span>
                        </Button>
                        <Button
                          type="button"
                          variant={lesson.isPublished ? "outline" : "default"}
                          size="sm"
                          disabled={Boolean(pending) || (!lesson.isPublished && !lesson.hasVideo)}
                          title={
                            !lesson.hasVideo && !lesson.isPublished ? t("videoRequired") : undefined
                          }
                          onClick={() =>
                            runAction(
                              lesson,
                              lesson.isPublished ? "unpublish" : "publish",
                              () => setLessonPublicationAction(lesson.id, !lesson.isPublished),
                              lesson.isPublished ? "unpublishSuccess" : "publishSuccess",
                            )
                          }
                        >
                          {isPublishing ? (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : lesson.isPublished ? (
                            <GlobeLock className="size-3.5" aria-hidden="true" />
                          ) : (
                            <Globe className="size-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {isPublishing
                              ? lesson.isPublished
                                ? t("unpublishing")
                                : t("publishing")
                              : lesson.isPublished
                                ? t("unpublish")
                                : t("publish")}
                          </span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                          disabled={Boolean(pending)}
                          onClick={() => setDeleteTarget(lesson)}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          <span>{t("delete")}</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </Card>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteConfirmDescription")}
              {deleteTarget ? (
                <span className="mt-2 block font-semibold text-foreground">
                  {deleteTarget.title}
                </span>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending?.action === "delete"}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              asChild
              className={cn(buttonVariants({ variant: "destructive" }))}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              <button type="button" disabled={pending?.action === "delete"}>
                {isDeletingNow(pending) ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="size-4" aria-hidden="true" />
                )}
                <span>{isDeletingNow(pending) ? t("deleting") : t("delete")}</span>
              </button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function isDeletingNow(pending: { id: string; action: RowAction } | null) {
  return pending?.action === "delete";
}

export { AdminLessonsTable };
