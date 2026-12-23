"use client";

import * as React from "react";
import {
  ArrowUpRight,
  CircleAlert,
  Eye,
  Film,
  Gift,
  Lock,
  Pencil,
  Search,
  Unlock,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import { setLessonAccessAction } from "@/app/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { Link, useRouter } from "@/i18n/navigation";
import type { AdminLesson, CatalogLesson } from "@/lib/data/academy";
import { formatDuration } from "@/lib/format";

type FreeTrialManagerProps = {
  freeLessons: AdminLesson[];
  lockedLessons: AdminLesson[];
  publicFreeLessons: CatalogLesson[];
};

const ERROR_KEYS = {
  unauthorized: "errors.unauthorized",
  notFound: "errors.notFound",
  validation: "errors.validation",
  invalidState: "errors.validation",
  unexpected: "errors.unexpected",
} as const;

function actionErrorKey(code: string) {
  return ERROR_KEYS[code as keyof typeof ERROR_KEYS] ?? ERROR_KEYS.unexpected;
}

function AdminFreeTrialManager({
  freeLessons,
  lockedLessons,
  publicFreeLessons,
}: FreeTrialManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [pendingId, setPendingId] = React.useState<string | null>(null);

  const allLessons = React.useMemo(
    () => [...freeLessons, ...lockedLessons],
    [freeLessons, lockedLessons],
  );

  const needle = query.trim().toLowerCase();
  const filteredFree = needle
    ? freeLessons.filter((lesson) =>
        `${lesson.title} ${lesson.courseTitle}`.toLowerCase().includes(needle),
      )
    : freeLessons;
  const filteredLocked = needle
    ? lockedLessons.filter((lesson) =>
        `${lesson.title} ${lesson.courseTitle}`.toLowerCase().includes(needle),
      )
    : lockedLessons;
  const hasFilters = Boolean(needle);

  const toggleAccess = async (lesson: AdminLesson) => {
    if (pendingId) return;
    setPendingId(lesson.id);
    try {
      const result = await setLessonAccessAction(lesson.id, !lesson.isFree);
      if (!result.ok) {
        toast.error(t(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(
        t(lesson.isFree ? "freeTrial.accessLockedSuccess" : "freeTrial.accessFreeSuccess"),
      );
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(t("errors.unexpected"));
    } finally {
      setPendingId(null);
    }
  };

  const stats = [
    {
      key: "free",
      label: t("freeTrial.stats.free"),
      value: freeLessons.length,
      icon: Unlock,
      tone: "bg-success-soft text-success",
    },
    {
      key: "locked",
      label: t("freeTrial.stats.locked"),
      value: lockedLessons.length,
      icon: Lock,
      tone: "bg-secondary text-primary",
    },
    {
      key: "public",
      label: t("freeTrial.stats.public"),
      value: publicFreeLessons.length,
      icon: Eye,
      tone: "bg-secondary text-primary",
    },
  ];

  const renderLessonTable = (lessons: AdminLesson[], emptyKey: string) => {
    if (allLessons.length === 0) {
      return (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <Gift className="size-5" />
          </span>
          <p className="text-small text-muted-foreground">{t("freeTrial.empty")}</p>
          <Link href="/admin/lessons/new" className={buttonVariants({ variant: "outline" })}>
            {t("freeTrial.createLesson")}
          </Link>
        </Card>
      );
    }
    if (lessons.length === 0) {
      return (
        <Card className="flex items-center gap-3 p-6 text-small text-muted-foreground">
          <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
          <span>{t(emptyKey as never)}</span>
        </Card>
      );
    }
    return (
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{t("freeTrial.columns.lesson")}</TableHead>
              <TableHead scope="col">{t("freeTrial.columns.course")}</TableHead>
              <TableHead scope="col">{t("freeTrial.columns.publication")}</TableHead>
              <TableHead scope="col">{t("freeTrial.columns.video")}</TableHead>
              <TableHead scope="col">{t("freeTrial.columns.duration")}</TableHead>
              <TableHead scope="col" className="text-end">
                {t("freeTrial.columns.actions")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lessons.map((lesson) => {
              const busy = pendingId === lesson.id;
              return (
                <TableRow key={lesson.id}>
                  <TableCell className="align-top">
                    <Link
                      href={`/admin/lessons/${lesson.id}`}
                      className="text-small font-semibold text-foreground hover:text-primary"
                    >
                      {lesson.title}
                    </Link>
                    <p className="text-caption text-muted-foreground">
                      #{lesson.lessonOrder}
                    </p>
                  </TableCell>
                  <TableCell className="align-top text-small text-foreground">
                    {lesson.courseTitle}
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant={lesson.isPublished ? "default" : "outline"}>
                      {lesson.isPublished
                        ? t("freeTrial.published")
                        : t("freeTrial.draft")}
                    </Badge>
                  </TableCell>
                  <TableCell className="align-top">
                    {lesson.hasVideo ? (
                      <Badge variant="success">
                        <Film className="size-3.5" aria-hidden="true" />
                        {t("freeTrial.videoReady")}
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        <CircleAlert className="size-3.5" aria-hidden="true" />
                        {t("freeTrial.videoMissing")}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="align-top font-latin text-small text-foreground">
                    {lesson.durationSeconds ? formatDuration(lesson.durationSeconds) : "—"}
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void toggleAccess(lesson)}
                      >
                        {lesson.isFree ? (
                          <Lock className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Unlock className="size-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {busy
                            ? t("freeTrial.updating")
                            : lesson.isFree
                              ? t("freeTrial.makeLocked")
                              : t("freeTrial.makeFree")}
                        </span>
                      </Button>
                      <Link
                        href={`/admin/lessons/${lesson.id}`}
                        className={buttonVariants({ variant: "ghost", size: "sm" })}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        <span>{t("common.edit")}</span>
                      </Link>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    );
  };

  return (
    <div className="flex flex-col gap-8">
      <section aria-label={t("freeTrial.statsLabel")} className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.key} className="flex items-center justify-between gap-3 p-5">
              <div className="min-w-0">
                <p className="text-small font-medium text-muted-foreground">{stat.label}</p>
                <p className="mt-1.5 font-latin text-h2 font-semibold text-foreground">
                  {stat.value}
                </p>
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

      <div className="flex flex-wrap items-center gap-2">
        <Link href="/admin/courses" className={buttonVariants({ variant: "outline" })}>
          {t("freeTrial.manageCourses")}
        </Link>
        <Link href="/courses" className={buttonVariants({ variant: "outline" })}>
          <Eye className="size-4" aria-hidden="true" />
          <span>{t("freeTrial.previewPublic")}</span>
          <ArrowUpRight className="flip-in-rtl size-4" aria-hidden="true" />
        </Link>
      </div>

      <Card className="p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_auto] md:items-end">
          <div className="flex flex-col gap-2">
            <Label htmlFor="free-trial-search">{t("freeTrial.searchLabel")}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="free-trial-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("freeTrial.searchPlaceholder")}
                className="ps-10"
                maxLength={120}
              />
            </div>
          </div>
          {hasFilters ? (
            <Button type="button" variant="ghost" onClick={() => setQuery("")}>
              {t("freeTrial.clearFilters")}
            </Button>
          ) : null}
        </div>
        <p className="mt-3 text-caption text-muted-foreground" role="status">
          {hasFilters
            ? t("freeTrial.resultsFiltered", {
                count: filteredFree.length + filteredLocked.length,
              })
            : t("freeTrial.resultsCount", { count: allLessons.length })}
        </p>
      </Card>

      <section aria-labelledby="free-lessons-title" className="flex flex-col gap-4">
        <div>
          <h2 id="free-lessons-title" className="text-h2 font-semibold text-foreground">
            {t("freeTrial.freeSection.title")}
          </h2>
          <p className="mt-1 text-body text-muted-foreground">
            {t("freeTrial.freeSection.description")}
          </p>
        </div>
        {renderLessonTable(filteredFree, "freeTrial.freeSection.empty")}
      </section>

      <section aria-labelledby="locked-lessons-title" className="flex flex-col gap-4">
        <div>
          <h2 id="locked-lessons-title" className="text-h2 font-semibold text-foreground">
            {t("freeTrial.lockedSection.title")}
          </h2>
          <p className="mt-1 text-body text-muted-foreground">
            {t("freeTrial.lockedSection.description")}
          </p>
        </div>
        {renderLessonTable(filteredLocked, "freeTrial.lockedSection.empty")}
      </section>

      <section aria-labelledby="public-free-title" className="flex flex-col gap-4">
        <div>
          <h2 id="public-free-title" className="text-h2 font-semibold text-foreground">
            {t("freeTrial.publicSection.title")}
          </h2>
          <p className="mt-1 text-body text-muted-foreground">
            {t("freeTrial.publicSection.description")}
          </p>
        </div>
        {publicFreeLessons.length === 0 ? (
          <Card className="flex flex-col gap-2 p-6 text-small text-muted-foreground">
            <p>{t("freeTrial.publicSection.empty")}</p>
            <p className="text-caption">{t("freeTrial.publicSection.emptyHint")}</p>
          </Card>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {publicFreeLessons.map((lesson) => (
              <li key={lesson.id}>
                <Card className="flex h-full flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-caption text-muted-foreground">{lesson.courseTitle}</p>
                      <h3 className="mt-0.5 text-small font-semibold text-foreground">
                        {lesson.title}
                      </h3>
                    </div>
                    <Badge variant="success">{t("freeTrial.freeBadge")}</Badge>
                  </div>
                  {lesson.description ? (
                    <p className="mt-2 line-clamp-2 text-caption text-muted-foreground">
                      {lesson.description}
                    </p>
                  ) : null}
                  <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
                    {lesson.durationSeconds ? (
                      <span className="text-caption text-muted-foreground">
                        {formatDuration(lesson.durationSeconds)}
                      </span>
                    ) : null}
                    <Link
                      href={`/courses/${lesson.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      <Eye className="size-3.5" aria-hidden="true" />
                      <span>{t("freeTrial.previewLesson")}</span>
                    </Link>
                    <Link
                      href={`/admin/lessons/${lesson.id}`}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      {t("common.edit")}
                    </Link>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export { AdminFreeTrialManager };
