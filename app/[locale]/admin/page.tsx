import type { Metadata } from "next";
import {
  Activity,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Clock3,
  FileQuestion,
  Film,
  FolderOpen,
  History,
  UserCheck,
  UsersRound,
  UserX,
} from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import { getAdminOverview, type RecentExam } from "@/lib/data/overview";
import { AUDIT_ACTION_LABEL_KEYS } from "@/lib/admin/labels";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.meta");

  return {
    title: t("overviewTitle"),
    description: t("overviewDescription"),
    robots: { index: false, follow: false },
  };
}

const STATUS_VARIANT = {
  ACTIVE: "success",
  PENDING: "warning",
  SUSPENDED: "destructive",
  INACTIVE: "outline",
} as const;

const EXAM_KIND_KEYS: Record<RecentExam["kind"], string> = {
  quiz: "overview.kindQuiz",
  simulation: "overview.kindSimulation",
  legacy: "overview.kindLegacy",
};

export default async function AdminOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("Admin");
  const overview = await getAdminOverview();
  const { stats, averageProgress, registrationChart, recentRegistrations, recentExams, recentLessons, recentActivity } =
    overview;

  const maxRegistrations = Math.max(1, ...registrationChart.map((item) => item.count));
  const monthFormatter = new Intl.DateTimeFormat(locale === "ar" ? "ar" : locale === "fr" ? "fr" : "es", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
  const statusLabels = {
    ACTIVE: t("status.active"),
    PENDING: t("status.pending"),
    SUSPENDED: t("status.suspended"),
    INACTIVE: t("status.inactive"),
  } as const;

  const statCards = [
    {
      key: "students",
      label: t("overview.stats.totalStudents"),
      value: stats.totalStudents,
      hint: t("overview.stats.activeHint", { count: stats.activeStudents }),
      icon: UsersRound,
      tone: "bg-secondary text-primary",
    },
    {
      key: "active",
      label: t("overview.stats.activeStudents"),
      value: stats.activeStudents,
      hint: t("overview.stats.pendingHint", { count: stats.pendingStudents }),
      icon: UserCheck,
      tone: "bg-success-soft text-success",
    },
    {
      key: "pending",
      label: t("overview.stats.pendingStudents"),
      value: stats.pendingStudents,
      hint: t("overview.stats.inactiveHint", {
        suspended: stats.suspendedStudents,
        inactive: stats.inactiveStudents,
      }),
      icon: Clock3,
      tone: "bg-warning-soft text-warning",
    },
    {
      key: "lessons",
      label: t("overview.stats.totalLessons"),
      value: stats.totalAcademyLessons,
      hint: t("overview.stats.coursesHint", { count: 0 }),
      icon: BookOpen,
      tone: "bg-secondary text-primary",
    },
    {
      key: "videos",
      label: t("overview.stats.totalVideos"),
      value: stats.totalVideos,
      hint: t("overview.stats.videosHint"),
      icon: Film,
      tone: "bg-secondary text-primary",
    },
    {
      key: "questions",
      label: t("overview.stats.totalQuestions"),
      value: stats.totalQuestions,
      hint: t("overview.stats.questionsHint", {
        quizzes: stats.totalQuizzes,
        simulations: stats.totalSimulations,
      }),
      icon: FileQuestion,
      tone: "bg-secondary text-primary",
    },
    {
      key: "exams",
      label: t("overview.stats.completedExams"),
      value: stats.completedExams,
      hint: t("overview.stats.examsHint"),
      icon: ClipboardCheck,
      tone: "bg-success-soft text-success",
    },
    {
      key: "progress",
      label: t("overview.stats.averageProgress"),
      value: `${averageProgress}%`,
      hint: t("overview.stats.progressHint"),
      icon: BarChart3,
      tone: "bg-secondary text-primary",
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("overview.eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("overview.title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("overview.description")}</p>
      </header>

      <section aria-label={t("overview.statsLabel")} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.key} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-small font-medium text-muted-foreground">{card.label}</p>
                  <p className="mt-2 font-latin text-h2 font-semibold text-foreground">{card.value}</p>
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-lg",
                    card.tone,
                  )}
                >
                  <Icon className="size-5" />
                </span>
              </div>
              <p className="mt-3 text-caption text-muted-foreground">{card.hint}</p>
            </Card>
          );
        })}
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("overview.chart.title")}
              </h2>
              <p className="mt-1 text-caption text-muted-foreground">
                {t("overview.chart.description")}
              </p>
            </div>
            <Badge variant="outline">{t("overview.chart.badge")}</Badge>
          </div>
          <div
            role="img"
            aria-label={t("overview.chart.ariaLabel")}
            className="mt-6 grid h-48 grid-cols-6 items-end gap-3 border-b border-border pb-2"
          >
            {registrationChart.map((item) => {
              const height = item.count > 0 ? Math.max(6, Math.round((item.count / maxRegistrations) * 100)) : 2;
              const date = new Date(`${item.month}-01T00:00:00.000Z`);
              return (
                <div key={item.month} className="flex h-full min-w-0 flex-col items-center justify-end gap-2">
                  <span className="font-latin text-caption font-semibold text-foreground">
                    {item.count}
                  </span>
                  <div
                    className={cn(
                      "w-full max-w-10 rounded-t-md",
                      item.count > 0 ? "bg-primary" : "bg-border",
                    )}
                    style={{ height: `${height}%` }}
                  />
                  <span className="max-w-full truncate text-caption text-muted-foreground">
                    {monthFormatter.format(date)}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-caption text-muted-foreground">{t("overview.chart.footnote")}</p>
        </Card>

        <Card className="flex flex-col p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("overview.avgProgress.title")}
              </h2>
              <p className="mt-1 text-caption text-muted-foreground">
                {t("overview.avgProgress.description")}
              </p>
            </div>
            <span className="font-latin text-h2 font-semibold text-primary">{averageProgress}%</span>
          </div>
          <Progress
            value={averageProgress}
            aria-label={t("overview.avgProgress.title")}
            className="mt-4 h-3"
          />
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-caption text-muted-foreground">{t("overview.avgProgress.quizzes")}</p>
              <p className="mt-1 font-latin text-h3 font-semibold text-foreground">
                {stats.totalQuizzes}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-caption text-muted-foreground">
                {t("overview.avgProgress.simulations")}
              </p>
              <p className="mt-1 font-latin text-h3 font-semibold text-foreground">
                {stats.totalSimulations}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/admin/students" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <UsersRound className="size-4" aria-hidden="true" />
              <span>{t("overview.quickLinks.students")}</span>
            </Link>
            <Link href="/admin/results" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <BarChart3 className="size-4" aria-hidden="true" />
              <span>{t("overview.quickLinks.results")}</span>
            </Link>
            <Link href="/admin/content" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <FolderOpen className="size-4" aria-hidden="true" />
              <span>{t("overview.quickLinks.content")}</span>
            </Link>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border p-5">
            <UsersRound className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("overview.recentRegistrations.title")}
              </h2>
              <p className="text-caption text-muted-foreground">
                {t("overview.recentRegistrations.description")}
              </p>
            </div>
          </div>
          {recentRegistrations.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">
              {t("overview.recentRegistrations.empty")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {recentRegistrations.map((student) => (
                <li
                  key={student.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/admin/students/${student.id}`}
                      className="text-small font-semibold text-foreground hover:text-primary"
                    >
                      {student.fullName}
                    </Link>
                    <p className="truncate text-caption text-muted-foreground" dir="ltr">
                      {student.email}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge
                      variant={
                        STATUS_VARIANT[student.status as keyof typeof STATUS_VARIANT] ?? "outline"
                      }
                    >
                      {statusLabels[student.status as keyof typeof statusLabels] ?? student.status}
                    </Badge>
                    <span className="text-caption text-muted-foreground">
                      {formatDate(student.createdAt, locale)}
                    </span>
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
                {t("overview.recentExams.title")}
              </h2>
              <p className="text-caption text-muted-foreground">
                {t("overview.recentExams.description")}
              </p>
            </div>
          </div>
          {recentExams.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">{t("overview.recentExams.empty")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {recentExams.map((exam) => (
                <li
                  key={`${exam.kind}-${exam.id}`}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-small font-semibold text-foreground">{exam.title}</p>
                    <p className="text-caption text-muted-foreground">
                      <Link
                        href={`/admin/students/${exam.studentId}`}
                        className="font-medium hover:text-primary"
                      >
                        {exam.studentName}
                      </Link>
                      {" · "}
                      {t(EXAM_KIND_KEYS[exam.kind] as never)}
                      {" · "}
                      {formatDateTime(exam.completedAt, locale)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-latin text-small font-semibold text-primary">
                      {exam.score}/{exam.totalQuestions} · {exam.percent}%
                    </span>
                    {exam.passed !== null ? (
                      <Badge variant={exam.passed ? "success" : "destructive"}>
                        {exam.passed ? t("overview.passed") : t("overview.failed")}
                      </Badge>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border p-5">
            <Film className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("overview.recentLessons.title")}
              </h2>
              <p className="text-caption text-muted-foreground">
                {t("overview.recentLessons.description")}
              </p>
            </div>
          </div>
          {recentLessons.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">
              {t("overview.recentLessons.empty")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {recentLessons.map((lesson) => (
                <li
                  key={lesson.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/admin/lessons/${lesson.id}`}
                      className="text-small font-semibold text-foreground hover:text-primary"
                    >
                      {lesson.title}
                    </Link>
                    <p className="text-caption text-muted-foreground">
                      {lesson.courseTitle} · {formatDateTime(lesson.updatedAt, locale)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Badge variant={lesson.isPublished ? "default" : "outline"}>
                      {lesson.isPublished ? t("overview.published") : t("overview.draft")}
                    </Badge>
                    <Badge variant={lesson.isFree ? "success" : "secondary"}>
                      {lesson.isFree ? t("overview.free") : t("overview.locked")}
                    </Badge>
                    <Badge variant={lesson.hasVideo ? "success" : "warning"}>
                      {lesson.hasVideo ? t("overview.videoReady") : t("overview.videoMissing")}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border p-5">
            <History className="size-5 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("overview.activity.title")}
              </h2>
              <p className="text-caption text-muted-foreground">
                {t("overview.activity.description")}
              </p>
            </div>
          </div>
          {recentActivity.length === 0 ? (
            <p className="p-5 text-small text-muted-foreground">
              {t("overview.activity.empty")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {recentActivity.map((entry) => {
                const actionKey = AUDIT_ACTION_LABEL_KEYS[entry.action];
                return (
                  <li
                    key={entry.id}
                    className="flex flex-col gap-1.5 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-secondary text-primary"
                      >
                        <Activity className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-small font-semibold text-foreground">
                          {actionKey ? t(actionKey as never) : entry.action}
                        </p>
                        <p className="text-caption text-muted-foreground">
                          {t("overview.activity.by", {
                            actor: entry.actorName ?? t("overview.activity.system"),
                            target: entry.targetName ?? entry.targetEmail ?? "—",
                          })}
                        </p>
                      </div>
                    </div>
                    <p className="shrink-0 text-caption text-muted-foreground sm:text-end">
                      {formatDateTime(entry.createdAt, locale)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <p className="flex items-start gap-2 text-caption text-muted-foreground">
        <UserX className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{t("overview.footerNote")}</span>
      </p>
    </div>
  );
}
