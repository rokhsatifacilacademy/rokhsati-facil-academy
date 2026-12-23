import type { Metadata } from "next";
import { BarChart3, CircleAlert, ClipboardCheck, Search, UsersRound } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { listRecentAssessmentAttempts, listStudentResults } from "@/lib/data/results";
import { formatDate, formatDateTime, formatDuration } from "@/lib/format";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.results");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminResultsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { locale } = await params;
  const queryParams = await searchParams;
  const rawQuery = Array.isArray(queryParams.q) ? queryParams.q[0] : queryParams.q;
  const query = (rawQuery ?? "").trim().slice(0, 120);

  const t = await getTranslations("Admin");
  const [results, attempts] = await Promise.all([
    listStudentResults({ query }),
    listRecentAssessmentAttempts({ limit: 50 }),
  ]);
  const { rows, totals } = results;
  const hasQuery = Boolean(query);
  const averageProgress =
    rows.length > 0
      ? Math.round(rows.reduce((sum, row) => sum + row.overallPercent, 0) / rows.length)
      : 0;

  const summary = [
    {
      key: "students",
      label: t("results.stats.students"),
      value: totals.students,
      icon: UsersRound,
      tone: "bg-secondary text-primary",
    },
    {
      key: "attempts",
      label: t("results.stats.attempts"),
      value: totals.attempts,
      icon: ClipboardCheck,
      tone: "bg-secondary text-primary",
    },
    {
      key: "mistakes",
      label: t("results.stats.mistakes"),
      value: totals.mistakes,
      icon: CircleAlert,
      tone: "bg-warning-soft text-warning",
    },
    {
      key: "progress",
      label: t("results.stats.avgProgress"),
      value: `${averageProgress}%`,
      icon: BarChart3,
      tone: "bg-success-soft text-success",
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">
          {t("results.eyebrow")}
        </p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("results.title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("results.description")}</p>
      </header>

      <section aria-label={t("results.statsLabel")} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summary.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.key} className="flex items-center justify-between gap-3 p-5">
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
            </Card>
          );
        })}
      </section>

      <Card className="p-5">
        <form method="get" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div className="flex flex-col gap-2">
            <Label htmlFor="results-search">{t("results.searchLabel")}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="results-search"
                name="q"
                type="search"
                defaultValue={query}
                placeholder={t("results.searchPlaceholder")}
                maxLength={120}
                className="ps-10"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={buttonVariants({ variant: "default" })}>
              <Search aria-hidden="true" />
              <span>{t("results.applyFilters")}</span>
            </button>
            {hasQuery ? (
              <Link href="/admin/results" className={buttonVariants({ variant: "ghost" })}>
                {t("results.clearFilters")}
              </Link>
            ) : null}
          </div>
        </form>
        <p className="mt-3 flex items-center gap-2 text-caption text-muted-foreground" role="status">
          <BarChart3 className="size-4 shrink-0" aria-hidden="true" />
          <span>
            {hasQuery
              ? t("results.resultsFiltered", { count: rows.length })
              : t("results.resultsCount", { count: rows.length })}
          </span>
        </p>
      </Card>

      {rows.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <BarChart3 className="size-5" />
          </span>
          <p className="text-small text-muted-foreground">
            {hasQuery ? t("results.emptyFiltered") : t("results.empty")}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t("results.columns.student")}</TableHead>
                <TableHead scope="col">{t("results.columns.status")}</TableHead>
                <TableHead scope="col">{t("results.columns.progress")}</TableHead>
                <TableHead scope="col">{t("results.columns.quiz")}</TableHead>
                <TableHead scope="col">{t("results.columns.simulator")}</TableHead>
                <TableHead scope="col">{t("results.columns.mistakes")}</TableHead>
                <TableHead scope="col">{t("results.columns.lastActivity")}</TableHead>
                <TableHead scope="col" className="text-end">
                  {t("results.columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.studentId}>
                  <TableCell className="align-top">
                    <Link
                      href={`/admin/results/${row.studentId}`}
                      className="text-small font-semibold text-foreground hover:text-primary"
                    >
                      {row.fullName}
                    </Link>
                    <p className="text-caption text-muted-foreground" dir="ltr">
                      {row.email}
                    </p>
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge
                      variant={
                        row.status === "ACTIVE"
                          ? "success"
                          : row.status === "PENDING"
                            ? "warning"
                            : row.status === "INACTIVE"
                              ? "outline"
                              : "destructive"
                      }
                    >
                      {row.status === "ACTIVE"
                        ? t("status.active")
                        : row.status === "PENDING"
                          ? t("status.pending")
                          : row.status === "INACTIVE"
                            ? t("status.inactive")
                            : t("status.suspended")}
                    </Badge>
                  </TableCell>
                  <TableCell className="align-top">
                    <p className="font-latin text-small font-semibold text-foreground">
                      {row.overallPercent}%
                    </p>
                    <Progress
                      value={row.overallPercent}
                      aria-label={t("results.columns.progress")}
                      className="mt-1.5 h-1.5 w-28"
                    />
                    <p className="mt-1 text-caption text-muted-foreground">
                      {t("results.lessonsCount", {
                        completed: row.completedLessons,
                        total: row.totalLessons,
                      })}
                    </p>
                  </TableCell>
                  <TableCell className="align-top">
                    {row.quizAttempts === 0 ? (
                      <span className="text-caption text-muted-foreground">
                        {t("results.noAttempts")}
                      </span>
                    ) : (
                      <>
                        <p className="font-latin text-small font-semibold text-foreground">
                          {row.quizBestPercent === null ? "—" : `${row.quizBestPercent}%`}
                        </p>
                        <p className="text-caption text-muted-foreground">
                          {t("results.attemptsCount", { count: row.quizAttempts })}
                        </p>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    {row.simulationAttempts === 0 ? (
                      <span className="text-caption text-muted-foreground">
                        {t("results.noAttempts")}
                      </span>
                    ) : (
                      <>
                        <p className="font-latin text-small font-semibold text-foreground">
                          {row.simulationBestPercent === null
                            ? "—"
                            : `${row.simulationBestPercent}%`}
                        </p>
                        <p className="text-caption text-muted-foreground">
                          {t("results.attemptsCount", { count: row.simulationAttempts })}
                        </p>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="align-top font-latin text-small text-foreground">
                    {row.totalMistakes}
                  </TableCell>
                  <TableCell className="align-top text-caption whitespace-nowrap text-muted-foreground">
                    {row.lastActivityAt
                      ? formatDateTime(row.lastActivityAt, locale)
                      : t("results.never")}
                  </TableCell>
                  <TableCell className="align-top text-end">
                    <Link
                      href={`/admin/results/${row.studentId}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {t("results.viewReport")}
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <section aria-labelledby="recent-attempts-title" className="flex flex-col gap-4">
        <div>
          <h2 id="recent-attempts-title" className="text-h2 font-semibold text-foreground">
            {t("results.recent.title")}
          </h2>
          <p className="mt-1 text-body text-muted-foreground">{t("results.recent.description")}</p>
        </div>
        {attempts.length === 0 ? (
          <Card className="flex items-center gap-3 p-6 text-small text-muted-foreground">
            <ClipboardCheck className="size-4 shrink-0" aria-hidden="true" />
            <span>{t("results.recent.empty")}</span>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{t("results.recent.columns.student")}</TableHead>
                  <TableHead scope="col">{t("results.recent.columns.kind")}</TableHead>
                  <TableHead scope="col">{t("results.recent.columns.title")}</TableHead>
                  <TableHead scope="col">{t("results.recent.columns.score")}</TableHead>
                  <TableHead scope="col">{t("results.recent.columns.mistakes")}</TableHead>
                  <TableHead scope="col">{t("results.recent.columns.result")}</TableHead>
                  <TableHead scope="col">{t("results.recent.columns.date")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attempts.map((attempt) => (
                  <TableRow key={`${attempt.kind}-${attempt.id}`}>
                    <TableCell className="align-top">
                      <Link
                        href={`/admin/results/${attempt.studentId}`}
                        className="text-small font-semibold text-foreground hover:text-primary"
                      >
                        {attempt.studentName}
                      </Link>
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={attempt.kind === "simulation" ? "secondary" : "outline"}>
                        {attempt.kind === "simulation"
                          ? t("results.recent.kindSimulation")
                          : t("results.recent.kindQuiz")}
                      </Badge>
                    </TableCell>
                    <TableCell className="align-top text-small text-foreground">
                      {attempt.title}
                    </TableCell>
                    <TableCell className="align-top font-latin text-small text-foreground">
                      {attempt.score}/{attempt.totalQuestions} ({attempt.percent}%)
                      {attempt.durationSeconds ? (
                        <span className="block text-caption text-muted-foreground">
                          {formatDuration(attempt.durationSeconds)}
                        </span>
                      ) : null}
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
          </Card>
        )}
      </section>

      <p className="text-caption text-muted-foreground">{t("results.footerNote")}</p>
    </div>
  );
}
