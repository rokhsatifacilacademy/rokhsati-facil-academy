import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileText,
  Film,
  Lightbulb,
  Lock,
  PlayCircle,
  Target,
  Trophy,
  Unlock,
} from "lucide-react";
import { getTranslations } from "next-intl/server";

import { SubmitButton } from "@/components/shared/submit-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { startLessonAndOpenAction } from "@/app/actions/learning";
import { Link } from "@/i18n/navigation";
import { requireStudentAccess } from "@/lib/auth/guards";
import { getStudentLearningDashboard } from "@/lib/data/academy";
import { getStudentDashboard } from "@/lib/data/learning";
import { durationInMinutes, formatDate, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

function statusBadgeVariant(status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED") {
  if (status === "COMPLETED") return "success" as const;
  if (status === "IN_PROGRESS") return "warning" as const;
  return "secondary" as const;
}

export default async function StudentDashboard({
  locale,
  nextPath,
}: {
  locale: string;
  nextPath?: string;
}) {
  const user = await requireStudentAccess(locale, nextPath);
  const t = await getTranslations("Student");
  const [data, academy] = await Promise.all([
    getStudentDashboard(locale),
    getStudentLearningDashboard(locale),
  ]);
  const { library, tests, continueLesson } = data;
  const mockTest = tests.tests.find((test) => test.kind === "MOCK_EXAM") ?? tests.tests[0];
  const practiceTest = tests.tests.find((test) => test.kind === "PRACTICE") ?? tests.tests[0];

  const statusLabel = {
    NOT_STARTED: t("lessons.notStarted"),
    IN_PROGRESS: t("lessons.inProgress"),
    COMPLETED: t("lessons.completed"),
  } as const;

  return (
    <div className="flex flex-col gap-10">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">
          {t("dashboard.eyebrow")}
        </p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">
          {t("dashboard.greeting", { name: user.fullName })}
        </h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("dashboard.subtitle")}</p>
      </header>

      {/* A. Video lessons (academy) */}
      <section aria-labelledby="academy-title" className="flex flex-col gap-5">
        <div className="max-w-3xl">
          <p className="text-overline font-semibold text-primary uppercase">
            {t("academy.eyebrow")}
          </p>
          <h2 id="academy-title" className="mt-2 text-h2 font-semibold text-foreground">
            {t("academy.title")}
          </h2>
          <p className="mt-2 text-body text-muted-foreground">{t("academy.description")}</p>
        </div>

        {academy.courses.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-8 text-center">
            <span
              aria-hidden="true"
              className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
            >
              <Film className="size-5" />
            </span>
            <h3 className="text-h3 font-semibold text-foreground">{t("academy.emptyTitle")}</h3>
            <p className="max-w-md text-small text-muted-foreground">{t("academy.emptyBody")}</p>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-small font-medium text-muted-foreground">
                      {t("academy.totalLessons")}
                    </p>
                    <p className="mt-2 text-h2 font-semibold text-foreground">
                      {academy.totalLessons}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
                  >
                    <Film className="size-5" />
                  </span>
                </div>
                <p className="mt-3 text-caption text-muted-foreground">
                  {t("academy.inProgressLessons")}: {academy.inProgressLessons}
                </p>
              </Card>
              <Card className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-small font-medium text-muted-foreground">
                      {t("academy.availableLessons")}
                    </p>
                    <p className="mt-2 text-h2 font-semibold text-foreground">
                      {academy.availableLessons}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success"
                  >
                    <Unlock className="size-5" />
                  </span>
                </div>
                <p className="mt-3 text-caption text-muted-foreground">{t("academy.freeLabel")}</p>
              </Card>
              <Card className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-small font-medium text-muted-foreground">
                      {t("academy.lockedLessons")}
                    </p>
                    <p className="mt-2 text-h2 font-semibold text-foreground">
                      {academy.lockedLessons}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
                  >
                    <Lock className="size-5" />
                  </span>
                </div>
                <p className="mt-3 text-caption text-muted-foreground">
                  {t("academy.lockedLabel")}
                </p>
              </Card>
              <Card className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-small font-medium text-muted-foreground">
                      {t("academy.completedLessons")}
                    </p>
                    <p className="mt-2 text-h2 font-semibold text-foreground">
                      {academy.completedLessons}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success"
                  >
                    <CheckCircle2 className="size-5" />
                  </span>
                </div>
                <Progress
                  value={academy.overallPercent}
                  aria-label={t("academy.courseProgress")}
                  className="mt-3"
                />
                <p className="mt-2 text-caption text-muted-foreground">{academy.overallPercent}%</p>
              </Card>
            </div>

            <div className="flex flex-col gap-5">
              {academy.courses.map((course) => (
                <Card key={course.id} className="p-5 sm:p-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="max-w-2xl">
                      <h3 className="text-h3 font-semibold text-foreground">{course.title}</h3>
                      {course.description ? (
                        <p className="mt-1.5 text-small text-muted-foreground">
                          {course.description}
                        </p>
                      ) : null}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">
                          {t("academy.totalLessons")}: {course.totalLessons}
                        </Badge>
                        <Badge variant="success">
                          {t("academy.availableLessons")}: {course.availableLessons}
                        </Badge>
                        <Badge variant="outline">
                          {t("academy.lockedLessons")}: {course.lockedLessons}
                        </Badge>
                      </div>
                    </div>
                    <div className="w-full shrink-0 rounded-lg border border-border bg-background p-3 lg:w-64">
                      <div className="flex items-center justify-between gap-2 text-caption font-semibold text-muted-foreground">
                        <span>{t("academy.courseProgress")}</span>
                        <span>{course.progressPercent}%</span>
                      </div>
                      <Progress
                        value={course.progressPercent}
                        aria-label={`${course.title} — ${t("academy.courseProgress")}`}
                        className="mt-2"
                      />
                      <p className="mt-1.5 text-caption text-muted-foreground">
                        {t("academy.courseLessonsCount", {
                          completed: course.completedLessons,
                          total: course.totalLessons,
                        })}
                      </p>
                    </div>
                  </div>

                  <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {course.lessons.map((lesson, index) => {
                      const minutes = durationInMinutes(lesson.durationSeconds);
                      const durationLabel = minutes
                        ? t("academy.durationMinutes", { minutes })
                        : formatDuration(lesson.durationSeconds);

                      return (
                        <li
                          key={lesson.id}
                          className="flex flex-col overflow-hidden rounded-xl border border-border bg-background"
                        >
                          <div className="relative aspect-video w-full overflow-hidden bg-primary">
                            {lesson.thumbnailUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={lesson.thumbnailUrl}
                                alt=""
                                loading="lazy"
                                className="size-full object-cover"
                              />
                            ) : (
                              <div
                                aria-hidden="true"
                                className="flex size-full items-center justify-center bg-secondary text-primary"
                              >
                                <PlayCircle className="size-9" />
                              </div>
                            )}
                          </div>
                          <div className="flex flex-1 flex-col gap-2 p-4">
                            <p className="text-caption text-muted-foreground">
                              {t("academy.lessonNumber", {
                                number: lesson.lessonOrder || index + 1,
                              })}
                              {durationLabel ? ` · ${durationLabel}` : ""}
                            </p>
                            <h4 className="text-body font-semibold text-foreground">
                              {lesson.title}
                            </h4>
                            {lesson.description ? (
                              <p className="line-clamp-2 text-small text-muted-foreground">
                                {lesson.description}
                              </p>
                            ) : null}
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant={lesson.isFree ? "success" : "secondary"}>
                                {lesson.isFree ? (
                                  <Unlock className="size-3.5" aria-hidden="true" />
                                ) : (
                                  <Lock className="size-3.5" aria-hidden="true" />
                                )}
                                {lesson.isFree ? t("academy.freeLabel") : t("academy.lockedLabel")}
                              </Badge>
                              {lesson.status !== "NOT_STARTED" ? (
                                <Badge
                                  variant={lesson.status === "COMPLETED" ? "success" : "warning"}
                                >
                                  {lesson.status === "COMPLETED"
                                    ? t("lessons.completed")
                                    : t("lessons.inProgress")}
                                </Badge>
                              ) : null}
                            </div>
                            {lesson.status !== "NOT_STARTED" ? (
                              <div>
                                <Progress
                                  value={lesson.progressPercent}
                                  aria-label={`${lesson.title} — ${t("academy.progressLabel")}`}
                                  className="mt-1"
                                />
                                <p className="mt-1 text-caption text-muted-foreground">
                                  {t("academy.progressLabel")}: {lesson.progressPercent}%
                                </p>
                              </div>
                            ) : null}
                            <div className="mt-auto pt-2">
                              <Link
                                href={`/courses/${lesson.id}`}
                                className={cn(buttonVariants({ size: "sm" }), "w-full")}
                              >
                                <PlayCircle className="size-4" aria-hidden="true" />
                                <span>
                                  {lesson.status === "COMPLETED"
                                    ? t("academy.review")
                                    : lesson.status === "IN_PROGRESS"
                                      ? t("academy.continue")
                                      : t("academy.watch")}
                                </span>
                              </Link>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              ))}
            </div>
          </>
        )}
      </section>

      {/* A2. Legacy course progress */}
      <section aria-labelledby="progress-summary-title">
        <h2 id="progress-summary-title" className="sr-only">
          {t("dashboard.overallProgress")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="p-5 sm:col-span-2 xl:col-span-1">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-small font-medium text-muted-foreground">
                  {t("dashboard.overallProgress")}
                </p>
                <p className="mt-2 text-h2 font-semibold text-foreground">
                  {library.overallPercent}%
                </p>
              </div>
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
              >
                <Target className="size-5" />
              </span>
            </div>
            <Progress
              value={library.overallPercent}
              aria-label={t("dashboard.overallProgress")}
              className="mt-4"
            />
            <p className="mt-3 text-caption text-muted-foreground">
              {t("dashboard.overallProgressHint", {
                completed: library.completedLessons,
                total: library.totalLessons,
              })}
            </p>
          </Card>

          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-small font-medium text-muted-foreground">
                  {t("dashboard.completedLessons")}
                </p>
                <p className="mt-2 text-h2 font-semibold text-foreground">
                  {library.completedLessons}
                </p>
              </div>
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success"
              >
                <CheckCircle2 className="size-5" />
              </span>
            </div>
            <p className="mt-3 text-caption text-muted-foreground">
              {t("dashboard.overallProgressHint", {
                completed: library.completedLessons,
                total: library.totalLessons,
              })}
            </p>
          </Card>

          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-small font-medium text-muted-foreground">
                  {t("dashboard.remainingLessons")}
                </p>
                <p className="mt-2 text-h2 font-semibold text-foreground">
                  {library.remainingLessons}
                </p>
              </div>
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
              >
                <Clock3 className="size-5" />
              </span>
            </div>
            <p className="mt-3 text-caption text-muted-foreground">
              {t("dashboard.inProgressHint", { count: library.inProgressLessons })}
            </p>
          </Card>

          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-small font-medium text-muted-foreground">
                  {t("dashboard.completedTests")}
                </p>
                <p className="mt-2 text-h2 font-semibold text-foreground">{tests.completedTests}</p>
              </div>
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
              >
                <ClipboardCheck className="size-5" />
              </span>
            </div>
            <p className="mt-3 text-caption text-muted-foreground">
              {tests.bestScorePercent === null
                ? t("dashboard.noScoreYet")
                : t("dashboard.bestScoreValue", { percent: tests.bestScorePercent })}
            </p>
          </Card>
        </div>
      </section>

      {/* Continue learning + latest result */}
      <section className="grid gap-5 lg:grid-cols-2">
        <Card className="flex flex-col p-6">
          <div className="flex items-center gap-2 text-primary">
            <PlayCircle className="size-5" aria-hidden="true" />
            <h2 className="text-h3 font-semibold text-foreground">
              {t("dashboard.continueTitle")}
            </h2>
          </div>
          {continueLesson ? (
            <>
              <p className="mt-4 text-caption font-semibold text-muted-foreground uppercase">
                {continueLesson.moduleTitle}
              </p>
              <h3 className="mt-1 text-h3 font-semibold text-foreground">{continueLesson.title}</h3>
              <p className="mt-2 text-small text-muted-foreground">{continueLesson.summary}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Badge variant={statusBadgeVariant(continueLesson.status)}>
                  {statusLabel[continueLesson.status]}
                </Badge>
                <span className="text-caption text-muted-foreground">
                  {t("lessons.duration", { minutes: continueLesson.durationMinutes })}
                </span>
                {continueLesson.lastAccessedAt ? (
                  <span className="text-caption text-muted-foreground">
                    {t("dashboard.lastAccessed", {
                      date: formatDate(continueLesson.lastAccessedAt, locale),
                    })}
                  </span>
                ) : null}
              </div>
              <div className="mt-5">
                <Link
                  href={`/student/lessons/${continueLesson.slug}`}
                  className={buttonVariants({ variant: "default" })}
                >
                  <span>
                    {continueLesson.status === "COMPLETED"
                      ? t("dashboard.reviewAction")
                      : continueLesson.status === "IN_PROGRESS"
                        ? t("dashboard.continueAction")
                        : t("dashboard.startAction")}
                  </span>
                  <ArrowRight className="flip-in-rtl" aria-hidden="true" />
                </Link>
              </div>
            </>
          ) : (
            <p className="mt-4 text-small text-muted-foreground">{t("dashboard.continueEmpty")}</p>
          )}
        </Card>

        <Card className="flex flex-col p-6">
          <div className="flex items-center gap-2 text-primary">
            <Trophy className="size-5" aria-hidden="true" />
            <h2 className="text-h3 font-semibold text-foreground">{t("dashboard.latestResult")}</h2>
          </div>
          {tests.latestAttempt ? (
            <>
              <p className="mt-4 text-caption font-semibold text-muted-foreground uppercase">
                {tests.latestAttempt.kind === "MOCK_EXAM"
                  ? t("tests.mockExam")
                  : t("tests.practice")}
              </p>
              <h3 className="mt-1 text-h3 font-semibold text-foreground">
                {tests.latestAttempt.testTitle}
              </h3>
              <p className="mt-3 text-h2 font-semibold text-primary">
                {t("dashboard.latestResultValue", {
                  score: tests.latestAttempt.score,
                  total: tests.latestAttempt.totalQuestions,
                  percent: tests.latestAttempt.percent,
                })}
              </p>
              <p className="mt-1 text-caption text-muted-foreground">
                {t("tests.completedAt", {
                  date: formatDate(tests.latestAttempt.completedAt, locale),
                })}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link
                  href={`/student/tests/${tests.latestAttempt.testSlug}/result/${tests.latestAttempt.id}`}
                  className={buttonVariants({ variant: "outline" })}
                >
                  {t("tests.viewResult")}
                </Link>
                {practiceTest ? (
                  <Link
                    href={`/student/tests/${practiceTest.slug}`}
                    className={buttonVariants({ variant: "default" })}
                  >
                    <span>{t("dashboard.startTests")}</span>
                    <ArrowRight className="flip-in-rtl" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </>
          ) : (
            <div className="mt-4 flex flex-1 flex-col items-start">
              <p className="text-small text-muted-foreground">{t("dashboard.latestResultEmpty")}</p>
              {practiceTest ? (
                <Link
                  href={`/student/tests/${practiceTest.slug}`}
                  className={cn(buttonVariants({ variant: "default" }), "mt-5")}
                >
                  <span>{t("dashboard.startTests")}</span>
                  <ArrowRight className="flip-in-rtl" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          )}
        </Card>
      </section>

      {/* B. Lessons / modules */}
      <section aria-labelledby="modules-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h2 id="modules-title" className="text-h2 font-semibold text-foreground">
              {t("dashboard.lessonsTitle")}
            </h2>
            <p className="mt-2 text-body text-muted-foreground">
              {t("dashboard.lessonsDescription")}
            </p>
          </div>
          <Link
            href="/student/lessons"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "self-start")}
          >
            <span>{t("dashboard.lessonsAll")}</span>
            <ArrowRight className="flip-in-rtl" aria-hidden="true" />
          </Link>
        </div>

        {library.modules.length === 0 ? (
          <Card className="mt-5 p-6 text-small text-muted-foreground">
            {t("dashboard.continueEmpty")}
          </Card>
        ) : (
          <div className="mt-5 grid gap-5">
            {library.modules.map((module) => (
              <Card key={module.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="max-w-2xl">
                    <h3 className="text-h3 font-semibold text-foreground">{module.title}</h3>
                    <p className="mt-1.5 text-small text-muted-foreground">{module.description}</p>
                  </div>
                  <div className="w-full shrink-0 rounded-lg border border-border bg-background p-3 lg:w-56">
                    <div className="flex items-center justify-between gap-2 text-caption font-semibold text-muted-foreground">
                      <span>{t("lessons.moduleProgressLabel")}</span>
                      <span>{module.progressPercent}%</span>
                    </div>
                    <Progress
                      value={module.progressPercent}
                      aria-label={`${module.title} — ${t("lessons.moduleProgressLabel")}`}
                      className="mt-2"
                    />
                    <p className="mt-1.5 text-caption text-muted-foreground">
                      {t("lessons.moduleProgress", {
                        completed: module.completedCount,
                        total: module.totalCount,
                      })}
                    </p>
                  </div>
                </div>

                <ul className="mt-5 divide-y divide-border border-t border-border">
                  {module.lessons.map((lesson) => (
                    <li
                      key={lesson.id}
                      className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-body font-semibold text-foreground">
                            {lesson.title}
                          </h4>
                          <Badge variant={statusBadgeVariant(lesson.status)}>
                            {statusLabel[lesson.status]}
                          </Badge>
                        </div>
                        <p className="mt-1 text-small text-muted-foreground">{lesson.summary}</p>
                        <p className="mt-1.5 text-caption text-muted-foreground">
                          {t("lessons.duration", { minutes: lesson.durationMinutes })}
                        </p>
                      </div>
                      <div className="shrink-0">
                        {lesson.status === "COMPLETED" ? (
                          <Link
                            href={`/student/lessons/${lesson.slug}`}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            <span>{t("lessons.review")}</span>
                          </Link>
                        ) : (
                          <form action={startLessonAndOpenAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="slug" value={lesson.slug} />
                            <SubmitButton
                              variant="default"
                              size="sm"
                              pendingLabel={t("lessons.opening")}
                            >
                              {lesson.status === "IN_PROGRESS"
                                ? t("lessons.continue")
                                : t("lessons.start")}
                            </SubmitButton>
                          </form>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* C. Tests */}
      <section aria-labelledby="tests-overview-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h2 id="tests-overview-title" className="text-h2 font-semibold text-foreground">
              {t("dashboard.testsTitle")}
            </h2>
            <p className="mt-2 text-body text-muted-foreground">
              {t("dashboard.testsDescription")}
            </p>
          </div>
          <Link
            href="/student/tests"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "self-start")}
          >
            <span>{t("dashboard.testsAll")}</span>
            <ArrowRight className="flip-in-rtl" aria-hidden="true" />
          </Link>
        </div>

        {tests.tests.length === 0 ? (
          <Card className="mt-5 p-6 text-small text-muted-foreground">{t("tests.empty")}</Card>
        ) : (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {tests.tests.map((test) => (
              <Card key={test.id} className="flex flex-col p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Badge variant={test.kind === "MOCK_EXAM" ? "accent" : "secondary"}>
                      {test.kind === "MOCK_EXAM" ? t("tests.mockExam") : t("tests.practice")}
                    </Badge>
                    <h3 className="mt-2 text-h3 font-semibold text-foreground">{test.title}</h3>
                  </div>
                  <span className="text-caption font-semibold text-muted-foreground">
                    {t("tests.questionsCount", { count: test.questionCount })}
                  </span>
                </div>
                <p className="mt-2 text-small text-muted-foreground">{test.description}</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-border bg-background p-3 text-small">
                  <div>
                    <dt className="text-caption text-muted-foreground">
                      {t("tests.bestScoreLabel")}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {test.bestScorePercent === null
                        ? t("tests.noAttempts")
                        : `${test.bestScorePercent}%`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted-foreground">
                      {t("tests.attemptsLabel")}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-foreground">{test.attemptsCount}</dd>
                  </div>
                </dl>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Link
                    href={`/student/tests/${test.slug}`}
                    className={buttonVariants({ variant: "default", size: "sm" })}
                  >
                    <span>{test.attemptsCount > 0 ? t("tests.retake") : t("tests.start")}</span>
                    <ArrowRight className="flip-in-rtl" aria-hidden="true" />
                  </Link>
                  {test.latestAttempt ? (
                    <Link
                      href={`/student/tests/${test.slug}/result/${test.latestAttempt.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {t("tests.viewResult")}
                    </Link>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}

        {tests.attempts.length > 0 ? (
          <Card className="mt-5 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-h3 font-semibold text-foreground">
                {t("tests.latestResultsTitle")}
              </h3>
              <Link
                href="/student/tests"
                className="text-small font-semibold text-primary underline-offset-4 hover:underline"
              >
                {t("tests.historyTitle")}
              </Link>
            </div>
            <ul className="mt-4 divide-y divide-border border-t border-border">
              {tests.attempts.slice(0, 3).map((attempt) => (
                <li
                  key={attempt.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-small font-semibold text-foreground">{attempt.testTitle}</p>
                    <p className="text-caption text-muted-foreground">
                      {t("tests.completedAt", {
                        date: formatDate(attempt.completedAt, locale),
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-small font-semibold text-primary">
                      {t("tests.scoreValue", {
                        score: attempt.score,
                        total: attempt.totalQuestions,
                      })}{" "}
                      · {attempt.percent}%
                    </span>
                    <Link
                      href={`/student/tests/${attempt.testSlug}/result/${attempt.id}`}
                      className="text-small font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      {t("tests.viewResult")}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </section>

      {/* D. Exam preparation resources */}
      <section aria-labelledby="resources-title">
        <div className="max-w-2xl">
          <h2 id="resources-title" className="text-h2 font-semibold text-foreground">
            {t("dashboard.resourcesTitle")}
          </h2>
          <p className="mt-2 text-body text-muted-foreground">
            {t("dashboard.resourcesDescription")}
          </p>
        </div>
        <div className="mt-5 grid gap-5 md:grid-cols-3">
          <Card className="flex flex-col p-5">
            <span
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <BookOpen className="size-5" />
            </span>
            <h3 className="mt-4 text-h3 font-semibold text-foreground">
              {t("dashboard.resourceSignsTitle")}
            </h3>
            <p className="mt-2 flex-1 text-small text-muted-foreground">
              {t("dashboard.resourceSignsBody")}
            </p>
            <Link
              href="/student/lessons"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4 self-start")}
            >
              <span>{t("dashboard.resourceSignsAction")}</span>
              <ArrowRight className="flip-in-rtl" aria-hidden="true" />
            </Link>
          </Card>
          <Card className="flex flex-col p-5">
            <span
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground"
            >
              <ClipboardCheck className="size-5" />
            </span>
            <h3 className="mt-4 text-h3 font-semibold text-foreground">
              {t("dashboard.resourceMockTitle")}
            </h3>
            <p className="mt-2 flex-1 text-small text-muted-foreground">
              {t("dashboard.resourceMockBody")}
            </p>
            {mockTest ? (
              <Link
                href={`/student/tests/${mockTest.slug}`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "mt-4 self-start",
                )}
              >
                <span>{t("dashboard.resourceMockAction")}</span>
                <ArrowRight className="flip-in-rtl" aria-hidden="true" />
              </Link>
            ) : null}
          </Card>
          <Card className="flex flex-col p-5">
            <span
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <Lightbulb className="size-5" />
            </span>
            <h3 className="mt-4 text-h3 font-semibold text-foreground">
              {t("dashboard.resourceTipsTitle")}
            </h3>
            <p className="mt-2 text-small text-muted-foreground">
              {t("dashboard.resourceTipsBody")}
            </p>
            <p className="mt-4 flex items-start gap-2 border-t border-border pt-3 text-caption text-muted-foreground">
              <FileText className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{t("dashboard.resourceTipsNote")}</span>
            </p>
          </Card>
        </div>
      </section>
    </div>
  );
}
