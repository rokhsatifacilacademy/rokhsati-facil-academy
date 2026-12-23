import type { Metadata } from "next";
import { ArrowLeft, BookOpen, ClipboardCheck, Film, UserRound } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { AdminStudentActions } from "@/components/admin/admin-student-actions";
import { LtrText } from "@/components/shared/bilingual-text";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import { getAdminStudentDetail } from "@/lib/data/admin";
import { getStudentAcademyActivity } from "@/lib/data/academy";
import { formatDate, formatDateTime, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.meta");

  return {
    title: t("studentDetail"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminStudentDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const t = await getTranslations("Admin");
  const detail = await getAdminStudentDetail(id);

  if (!detail) {
    notFound();
  }

  const [academyActivity, tStudent] = await Promise.all([
    getStudentAcademyActivity(id),
    getTranslations("Admin.student"),
  ]);

  const { student, lessons, attempts, quizAttempts, simulationAttempts } = detail;

  const statusLabel = {
    ACTIVE: t("status.active"),
    PENDING: t("status.pending"),
    SUSPENDED: t("status.suspended"),
    INACTIVE: t("status.inactive"),
  } as const;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/admin"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2")}
        >
          <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
          <span>{t("student.backToStudents")}</span>
        </Link>
      </div>

      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-overline font-semibold text-primary uppercase">
            {t("student.detailTitle")}
          </p>
          <h1 className="mt-2 text-h1 font-semibold text-foreground">{student.fullName}</h1>
          <p className="mt-2 text-body text-muted-foreground">{t("student.detailDescription")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge
              variant={
                student.status === "ACTIVE"
                  ? "success"
                  : student.status === "PENDING"
                    ? "warning"
                    : student.status === "INACTIVE"
                      ? "outline"
                      : "destructive"
              }
            >
              {statusLabel[student.status]}
            </Badge>
            <LtrText lang="en" dir="ltr" className="text-small text-muted-foreground">
              {student.email}
            </LtrText>
          </div>
        </div>
        <div className="shrink-0">
          <AdminStudentActions student={student} />
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <UserRound className="size-5" />
            </span>
            <h2 className="text-h3 font-semibold text-foreground">{t("student.accountTitle")}</h2>
          </div>
          <dl className="mt-5 divide-y divide-border border-t border-border">
            <div className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-small text-muted-foreground">{t("student.email")}</dt>
              <dd className="text-small font-semibold break-all text-foreground">
                <LtrText lang="en" dir="ltr">
                  {student.email}
                </LtrText>
              </dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-small text-muted-foreground">{t("student.username")}</dt>
              <dd className="text-small font-semibold text-foreground">
                {student.username ? (
                  <LtrText lang="en" dir="ltr">
                    {student.username}
                  </LtrText>
                ) : (
                  <span className="font-normal text-muted-foreground">
                    {t("student.noUsername")}
                  </span>
                )}
              </dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-small text-muted-foreground">{t("student.whatsapp")}</dt>
              <dd className="text-small font-semibold text-foreground">
                {student.whatsapp ? (
                  <LtrText lang="en" dir="ltr">
                    {student.whatsapp}
                  </LtrText>
                ) : (
                  <span className="font-normal text-muted-foreground">
                    {t("student.noWhatsapp")}
                  </span>
                )}
              </dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-small text-muted-foreground">{t("student.preferredLanguage")}</dt>
              <dd className="text-small font-semibold text-foreground">
                {t(`form.languages.${student.preferredLanguage}`)}
              </dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-small text-muted-foreground">{t("student.createdAt")}</dt>
              <dd className="text-small text-foreground">
                {formatDate(student.createdAt, locale)}
              </dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-small text-muted-foreground">{t("student.activatedAt")}</dt>
              <dd className="text-small text-foreground">
                {student.activatedAt
                  ? formatDateTime(student.activatedAt, locale)
                  : t("student.never")}
              </dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-small text-muted-foreground">{t("student.lastLogin")}</dt>
              <dd className="text-small text-foreground">
                {student.lastLoginAt
                  ? formatDateTime(student.lastLoginAt, locale)
                  : t("student.never")}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="text-h3 font-semibold text-foreground">{t("student.progressTitle")}</h2>
          <p className="mt-1 text-small text-muted-foreground">
            {t("student.progressDescription")}
          </p>
          <div className="mt-5 flex items-end justify-between gap-3">
            <p className="text-small font-semibold text-foreground">
              {t("student.progressLessons", {
                completed: student.completedLessons,
                total: student.totalLessons,
              })}
            </p>
            <p className="text-h2 font-semibold text-primary">{student.progressPercent}%</p>
          </div>
          <Progress
            value={student.progressPercent}
            aria-label={t("student.progressTitle")}
            className="mt-3 h-3"
          />
          <dl className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border bg-background p-3">
              <dt className="text-caption text-muted-foreground">{t("student.testsCompleted")}</dt>
              <dd className="mt-1 text-h3 font-semibold text-foreground">
                {student.attemptsCount}
              </dd>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <dt className="text-caption text-muted-foreground">{t("student.bestScore")}</dt>
              <dd className="mt-1 text-h3 font-semibold text-foreground">
                {student.bestScorePercent === null ? "—" : `${student.bestScorePercent}%`}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Film className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-h3 font-semibold text-foreground">{tStudent("academyTitle")}</h2>
              <p className="mt-0.5 text-caption text-muted-foreground">
                {tStudent("academyDescription")}
              </p>
            </div>
          </div>
          {academyActivity && academyActivity.totalLessons > 0 ? (
            <p className="text-small font-semibold text-primary">
              {tStudent("academyProgress", {
                completed: academyActivity.completedLessons,
                total: academyActivity.totalLessons,
              })}
            </p>
          ) : null}
        </div>
        {!academyActivity || academyActivity.lessons.length === 0 ? (
          <p className="p-5 text-small text-muted-foreground">{tStudent("academyEmpty")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {academyActivity.lessons.map((lesson) => (
              <li
                key={lesson.id}
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0">
                  <p className="text-caption text-muted-foreground">{lesson.courseTitle}</p>
                  <p className="text-small font-semibold text-foreground">{lesson.title}</p>
                  <p className="text-caption text-muted-foreground">
                    {lesson.lastWatchedAt
                      ? tStudent("academyLastWatched", {
                          date: formatDateTime(lesson.lastWatchedAt, locale),
                        })
                      : tStudent("academyNeverWatched")}
                    {lesson.durationSeconds ? ` · ${formatDuration(lesson.durationSeconds)}` : ""}
                  </p>
                </div>
                <Badge
                  variant={
                    lesson.completed
                      ? "success"
                      : lesson.watchedSeconds > 0
                        ? "warning"
                        : "secondary"
                  }
                >
                  {lesson.completed
                    ? tStudent("academyCompleted")
                    : lesson.watchedSeconds > 0
                      ? tStudent("academyInProgress")
                      : tStudent("academyNotStarted")}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border p-5">
            <BookOpen className="size-5 text-primary" aria-hidden="true" />
            <h2 className="text-h3 font-semibold text-foreground">{t("student.lessonsTitle")}</h2>
          </div>
          {lessons.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">{t("student.noLessons")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {lessons.map((lesson) => {
                const title =
                  locale === "ar"
                    ? lesson.titleAr
                    : locale === "fr"
                      ? lesson.titleFr
                      : lesson.titleEs;
                const moduleTitle =
                  locale === "ar"
                    ? lesson.moduleTitleAr
                    : locale === "fr"
                      ? lesson.moduleTitleFr
                      : lesson.moduleTitleEs;
                return (
                  <li
                    key={lesson.id}
                    className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="text-caption text-muted-foreground">{moduleTitle}</p>
                      <p className="text-small font-semibold text-foreground">{title}</p>
                      {lesson.completedAt ? (
                        <p className="text-caption text-muted-foreground">
                          {t("student.completedOn", {
                            date: formatDate(lesson.completedAt, locale),
                          })}
                        </p>
                      ) : lesson.lastAccessedAt ? (
                        <p className="text-caption text-muted-foreground">
                          {t("student.lastAccessedOn", {
                            date: formatDate(lesson.lastAccessedAt, locale),
                          })}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-caption font-semibold text-muted-foreground">
                        {lesson.progressPercentage}%
                      </span>
                      <Badge
                        variant={
                          lesson.status === "COMPLETED"
                            ? "success"
                            : lesson.status === "IN_PROGRESS"
                              ? "warning"
                              : "secondary"
                        }
                      >
                        {lesson.status === "COMPLETED"
                          ? t("student.lessonStatusCompleted")
                          : lesson.status === "IN_PROGRESS"
                            ? t("student.lessonStatusInProgress")
                            : t("student.lessonStatusNotStarted")}
                      </Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border p-5">
            <ClipboardCheck className="size-5 text-primary" aria-hidden="true" />
            <h2 className="text-h3 font-semibold text-foreground">{t("student.testsTitle")}</h2>
          </div>
          {attempts.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">{t("student.noAttempts")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {attempts.map((attempt) => {
                const title =
                  locale === "ar"
                    ? attempt.testTitleAr
                    : locale === "fr"
                      ? attempt.testTitleFr
                      : attempt.testTitleEs;
                return (
                  <li
                    key={attempt.id}
                    className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="text-small font-semibold text-foreground">{title}</p>
                      <p className="text-caption text-muted-foreground">
                        {formatDateTime(attempt.completedAt, locale)}
                      </p>
                    </div>
                    <p className="shrink-0 text-small font-semibold text-primary">
                      {attempt.score}/{attempt.totalQuestions} · {attempt.percent}%
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border p-5">
            <ClipboardCheck className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("student.quizResultsTitle")}
              </h2>
              <p className="text-caption text-muted-foreground">
                {t("student.quizResultsDescription")}
              </p>
            </div>
          </div>
          {quizAttempts.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">
              {t("student.noQuizAttempts")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {quizAttempts.map((attempt) => (
                <li
                  key={attempt.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-small font-semibold text-foreground">
                      {attempt.quizTitle}
                    </p>
                    <p className="text-caption text-muted-foreground">
                      {attempt.lessonTitle ? `${attempt.lessonTitle} · ` : ""}
                      {formatDateTime(attempt.completedAt, locale)}
                    </p>
                    <p className="text-caption text-muted-foreground">
                      {t("student.mistakesCount", { count: attempt.mistakes })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-small font-semibold text-primary">
                      {attempt.score}/{attempt.totalQuestions} · {attempt.percent}%
                    </span>
                    <Badge variant={attempt.passed ? "success" : "destructive"}>
                      {attempt.passed ? t("student.passed") : t("student.failed")}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border p-5">
            <ClipboardCheck className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("student.simulationResultsTitle")}
              </h2>
              <p className="text-caption text-muted-foreground">
                {t("student.simulationResultsDescription")}
              </p>
            </div>
          </div>
          {simulationAttempts.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">
              {t("student.noSimulationAttempts")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {simulationAttempts.map((attempt) => (
                <li
                  key={attempt.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-small font-semibold text-foreground">
                      {attempt.simulationTitle}
                    </p>
                    <p className="text-caption text-muted-foreground">
                      {formatDateTime(attempt.completedAt, locale)}
                      {attempt.durationSeconds !== null
                        ? ` · ${formatDuration(attempt.durationSeconds)}`
                        : ""}
                    </p>
                    <p className="text-caption text-muted-foreground">
                      {t("student.mistakesCount", { count: attempt.mistakes })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-small font-semibold text-primary">
                      {attempt.score}/{attempt.totalQuestions} · {attempt.percent}%
                    </span>
                    <Badge variant={attempt.passed ? "success" : "destructive"}>
                      {attempt.passed ? t("student.passed") : t("student.failed")}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
