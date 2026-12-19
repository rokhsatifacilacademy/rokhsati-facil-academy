import type { Metadata } from "next";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  CircleAlert,
  ClipboardCheck,
  GraduationCap,
  UserRound,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { getStudentPerformanceReport } from "@/lib/data/results";
import { formatDate, formatDateTime, formatDuration } from "@/lib/format";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.results");

  return {
    title: t("report.metaTitle"),
    description: t("report.metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminStudentResultPage({
  params,
}: {
  params: Promise<{ locale: string; studentId: string }>;
}) {
  const { locale, studentId } = await params;
  const report = await getStudentPerformanceReport(studentId);

  if (!report) {
    notFound();
  }

  const t = await getTranslations("Admin");
  const { detail, quizAttempts, simulationAttempts, categoryBreakdown } = report;
  const { student } = detail;

  const quizBest =
    quizAttempts.length > 0 ? Math.max(...quizAttempts.map((attempt) => attempt.percent)) : null;
  const simulationBest =
    simulationAttempts.length > 0
      ? Math.max(...simulationAttempts.map((attempt) => attempt.percent))
      : null;
  const totalMistakes =
    quizAttempts.reduce((sum, attempt) => sum + attempt.mistakes, 0) +
    simulationAttempts.reduce((sum, attempt) => sum + attempt.mistakes, 0);
  const totalAttempts = quizAttempts.length + simulationAttempts.length;
  const completedAcademyLessons = detail.academyLessons.filter((lesson) => lesson.completed).length;

  const statusLabel =
    student.status === "ACTIVE"
      ? t("status.active")
      : student.status === "PENDING"
        ? t("status.pending")
        : student.status === "INACTIVE"
          ? t("status.inactive")
          : t("status.suspended");

  const summary = [
    {
      key: "progress",
      label: t("results.report.summary.progress"),
      value: `${student.progressPercent}%`,
      hint: t("results.lessonsCount", {
        completed: student.completedLessons,
        total: student.totalLessons,
      }),
      icon: BarChart3,
      tone: "bg-secondary text-primary",
    },
    {
      key: "quiz",
      label: t("results.report.summary.quizBest"),
      value: quizBest === null ? "—" : `${quizBest}%`,
      hint: t("results.attemptsCount", { count: quizAttempts.length }),
      icon: ClipboardCheck,
      tone: "bg-secondary text-primary",
    },
    {
      key: "simulation",
      label: t("results.report.summary.simulationBest"),
      value: simulationBest === null ? "—" : `${simulationBest}%`,
      hint: t("results.attemptsCount", { count: simulationAttempts.length }),
      icon: GraduationCap,
      tone: "bg-secondary text-primary",
    },
    {
      key: "mistakes",
      label: t("results.report.summary.mistakes"),
      value: totalMistakes,
      hint: t("results.report.summary.attemptsHint", { count: totalAttempts }),
      icon: CircleAlert,
      tone: "bg-warning-soft text-warning",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/admin/results"
          className={buttonVariants({ variant: "ghost", size: "sm" }) + " -ms-2"}
        >
          <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
          <span>{t("results.report.backToResults")}</span>
        </Link>
      </div>

      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-overline font-semibold text-primary uppercase">
            {t("results.report.eyebrow")}
          </p>
          <h1 className="mt-2 text-h1 font-semibold text-foreground">{student.fullName}</h1>
          <p className="mt-2 text-body text-muted-foreground">{t("results.report.description")}</p>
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
              {statusLabel}
            </Badge>
            <span className="text-small text-muted-foreground" dir="ltr">
              {student.email}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin/students/${student.id}`}
            className={buttonVariants({ variant: "outline" })}
          >
            <UserRound className="size-4" aria-hidden="true" />
            <span>{t("results.report.openStudentProfile")}</span>
          </Link>
        </div>
      </header>

      <section
        aria-label={t("results.report.summaryLabel")}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {summary.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.key} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-small font-medium text-muted-foreground">{item.label}</p>
                  <p className="mt-1.5 font-latin text-h2 font-semibold text-foreground">
                    {item.value}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${item.tone}`}
                >
                  <Icon className="size-5" />
                </span>
              </div>
              <p className="mt-3 text-caption text-muted-foreground">{item.hint}</p>
            </Card>
          );
        })}
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("results.report.progressTitle")}
              </h2>
              <p className="mt-1 text-caption text-muted-foreground">
                {t("results.report.progressDescription")}
              </p>
            </div>
            <span className="font-latin text-h2 font-semibold text-primary">
              {student.progressPercent}%
            </span>
          </div>
          <Progress
            value={student.progressPercent}
            aria-label={t("results.report.progressTitle")}
            className="mt-4 h-3"
          />
          <dl className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-background p-3">
              <dt className="text-caption text-muted-foreground">
                {t("results.report.completedLessonsLabel")}
              </dt>
              <dd className="mt-1 font-latin text-h3 font-semibold text-foreground">
                {t("results.lessonsCount", {
                  completed: student.completedLessons,
                  total: student.totalLessons,
                })}
              </dd>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <dt className="text-caption text-muted-foreground">
                {t("results.report.academyLessonsLabel")}
              </dt>
              <dd className="mt-1 font-latin text-h3 font-semibold text-foreground">
                {t("results.lessonsCount", {
                  completed: completedAcademyLessons,
                  total: detail.academyLessons.length,
                })}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("results.report.categories.title")}
              </h2>
              <p className="mt-1 text-caption text-muted-foreground">
                {t("results.report.categories.description")}
              </p>
            </div>
            <BarChart3 className="size-5 shrink-0 text-primary" aria-hidden="true" />
          </div>
          {categoryBreakdown.length === 0 ? (
            <p className="mt-4 rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
              {t("results.report.categories.empty")}
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {categoryBreakdown.map((item) => (
                <li key={item.category} className="rounded-lg border border-border bg-background p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-small font-semibold text-foreground">{item.category}</p>
                    <p className="font-latin text-small font-semibold text-primary">
                      {item.percent}%
                    </p>
                  </div>
                  <Progress
                    value={item.percent}
                    aria-label={item.category}
                    className="mt-2 h-2"
                  />
                  <p className="mt-1.5 text-caption text-muted-foreground">
                    {t("results.report.categories.itemMeta", {
                      attempts: item.attempts,
                      mistakes: item.mistakes,
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-border p-5">
          <ClipboardCheck className="size-5 text-primary" aria-hidden="true" />
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("results.report.quizHistoryTitle")}
            </h2>
            <p className="text-caption text-muted-foreground">
              {t("results.report.quizHistoryDescription")}
            </p>
          </div>
        </div>
        {quizAttempts.length === 0 ? (
          <p className="p-5 text-small text-muted-foreground">
            {t("results.report.quizHistoryEmpty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t("results.report.columns.quiz")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.lesson")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.score")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.mistakes")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.result")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.date")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quizAttempts.map((attempt) => (
                <TableRow key={attempt.id}>
                  <TableCell className="align-top text-small font-semibold text-foreground">
                    {attempt.quizTitle}
                  </TableCell>
                  <TableCell className="align-top text-small text-foreground">
                    {attempt.lessonTitle ?? "—"}
                  </TableCell>
                  <TableCell className="align-top font-latin text-small text-foreground">
                    {attempt.score}/{attempt.totalQuestions} ({attempt.percent}%)
                  </TableCell>
                  <TableCell className="align-top font-latin text-small text-foreground">
                    {attempt.mistakes}
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant={attempt.passed ? "success" : "destructive"}>
                      {attempt.passed ? t("results.passed") : t("results.failed")}
                    </Badge>
                  </TableCell>
                  <TableCell className="align-top text-caption whitespace-nowrap text-muted-foreground">
                    {formatDateTime(attempt.completedAt, locale)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-border p-5">
          <GraduationCap className="size-5 text-primary" aria-hidden="true" />
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("results.report.simulationHistoryTitle")}
            </h2>
            <p className="text-caption text-muted-foreground">
              {t("results.report.simulationHistoryDescription")}
            </p>
          </div>
        </div>
        {simulationAttempts.length === 0 ? (
          <p className="p-5 text-small text-muted-foreground">
            {t("results.report.simulationHistoryEmpty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t("results.report.columns.simulation")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.score")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.mistakes")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.duration")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.result")}</TableHead>
                <TableHead scope="col">{t("results.report.columns.date")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {simulationAttempts.map((attempt) => (
                <TableRow key={attempt.id}>
                  <TableCell className="align-top text-small font-semibold text-foreground">
                    {attempt.simulationTitle}
                  </TableCell>
                  <TableCell className="align-top font-latin text-small text-foreground">
                    {attempt.score}/{attempt.totalQuestions} ({attempt.percent}%)
                  </TableCell>
                  <TableCell className="align-top font-latin text-small text-foreground">
                    {attempt.mistakes}
                  </TableCell>
                  <TableCell className="align-top font-latin text-small text-foreground">
                    {attempt.durationSeconds !== null
                      ? formatDuration(attempt.durationSeconds)
                      : "—"}
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant={attempt.passed ? "success" : "destructive"}>
                      {attempt.passed ? t("results.passed") : t("results.failed")}
                    </Badge>
                  </TableCell>
                  <TableCell className="align-top text-caption whitespace-nowrap text-muted-foreground">
                    {formatDateTime(attempt.completedAt, locale)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border p-5">
            <BookOpen className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("results.report.lessonsTitle")}
              </h2>
              <p className="text-caption text-muted-foreground">
                {t("results.report.lessonsDescription")}
              </p>
            </div>
          </div>
          {detail.academyLessons.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">
              {t("results.report.lessonsEmpty")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {detail.academyLessons.map((lesson) => (
                <li
                  key={lesson.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-caption text-muted-foreground">{lesson.courseTitle}</p>
                    <p className="text-small font-semibold text-foreground">{lesson.title}</p>
                    <p className="text-caption text-muted-foreground">
                      {lesson.lastWatchedAt
                        ? t("results.report.lastWatchedOn", {
                            date: formatDateTime(lesson.lastWatchedAt, locale),
                          })
                        : t("results.report.neverWatched")}
                      {lesson.durationSeconds ? ` · ${formatDuration(lesson.durationSeconds)}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Badge variant={lesson.completed ? "success" : lesson.watchedSeconds > 0 ? "warning" : "secondary"}>
                      {lesson.completed
                        ? t("results.report.lessonCompleted")
                        : lesson.watchedSeconds > 0
                          ? t("results.report.lessonInProgress")
                          : t("results.report.lessonNotStarted")}
                    </Badge>
                    {!lesson.isPublished ? (
                      <Badge variant="outline">{t("results.report.lessonDraft")}</Badge>
                    ) : null}
                    {lesson.isFree ? (
                      <Badge variant="secondary">{t("results.report.lessonFree")}</Badge>
                    ) : null}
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
                {t("results.report.legacyTitle")}
              </h2>
              <p className="text-caption text-muted-foreground">
                {t("results.report.legacyDescription")}
              </p>
            </div>
          </div>
          {detail.attempts.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">
              {t("results.report.legacyEmpty")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {detail.attempts.map((attempt) => {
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
                    <p className="shrink-0 font-latin text-small font-semibold text-primary">
                      {attempt.score}/{attempt.totalQuestions} · {attempt.percent}%
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="border-t border-border p-4 text-caption text-muted-foreground sm:px-5">
            {t("results.report.lastActivity", {
              date: student.lastLoginAt
                ? formatDateTime(student.lastLoginAt, locale)
                : t("results.never"),
              created: formatDate(student.createdAt, locale),
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
