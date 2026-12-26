"use client";

import { Fragment } from "react";

import { useCallback, useMemo, useState } from "react";
import { useTranslations, useLocale } from "next-intl";

import { ArrowRight, BookOpen, CheckCircle2, Unlock } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/format";
import type { CatalogCourse, CatalogLesson } from "@/lib/data/academy";

type DrillLevel = "course" | "lessons" | "episode";

type LessonState = {
  status: string;
  progressPercent: number;
};

type CourseBrowserProps = {
  courses: CatalogCourse[];
  courseProgress: ReadonlyMap<string, { completed: number; total: number }>;
  lessonProgress: ReadonlyMap<string, LessonState>;
};

const PERMITS = ["B", "A", "C", "D", "C+E"] as const;

function courseForPermit(courses: CatalogCourse[], permit: string): CatalogCourse | undefined {
  const escaped = permit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rx = new RegExp(`\\b${escaped}\\b`, "i");
  const byTitle = courses.find((course) => rx.test(course.title));
  if (byTitle) return byTitle;
  return permit === "B" ? courses[0] : undefined;
}

export function CourseBrowser({ courses, courseProgress, lessonProgress }: CourseBrowserProps) {
  const [activePermit, setActivePermit] = useState<string>(PERMITS[0]);
  const [drillCourse, setDrillCourse] = useState<CatalogCourse | null>(null);

  const activeCourse = useMemo(
    () => courseForPermit(courses, activePermit),
    [courses, activePermit],
  );

  const selectPermit = useCallback((permit: string) => {
    setActivePermit(permit);
    setDrillCourse(null);
  }, []);

  const exploreT = useTranslations("Public.explore");

  return (
    <div className="mt-12">
      <div
        role="tablist"
        aria-label={exploreT("title")}
        dir="ltr"
        className="inline-flex bg-white/90 border border-slate-200/80 p-1.5 rounded-2xl shadow-sm"
      >
        {PERMITS.map((permit) => (
          <button
            key={permit}
            role="tab"
            aria-selected={activePermit === permit}
            dir="ltr"
            type="button"
            onClick={() => selectPermit(permit)}
            className={cn(
              "shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition-colors",
              activePermit === permit
                ? "bg-brand-reviews-yellow text-brand-reviews-navy-deep font-bold shadow-sm"
                : "text-brand-reviews-navy-deep/60 hover:text-brand-reviews-navy-deep hover:bg-brand-reviews-surface/70",
            )}
          >
            {permit}
          </button>
        ))}
      </div>

      {drillCourse ? (
        <CourseDrilldown
          course={drillCourse}
          permit={activePermit}
          onClose={() => setDrillCourse(null)}
          courseProgress={courseProgress}
          lessonProgress={lessonProgress}
        />
      ) : activeCourse ? (
        <FeaturedCourseCard course={activeCourse} onExplore={() => setDrillCourse(activeCourse)} />
      ) : courses.length === 0 ? (
        <EmptyCoursesCard />
      ) : (
        <ComingSoonCard permit={activePermit} />
      )}
    </div>
  );
}

function FeaturedCourseCard({
  course,
  onExplore,
}: {
  course: CatalogCourse;
  onExplore: () => void;
}) {
  const t = useTranslations("Public.explore");
  const courseBrowserT = useTranslations("Public.courseBrowser");
  const coverUrl = course.lessons.find((lesson) => lesson.thumbnailUrl)?.thumbnailUrl ?? null;

  const metadata = [
    {
      label: t("lessonsCount", { count: course.totalLessons }),
      icon: <BookOpen className="size-3.5" aria-hidden="true" />,
    },
    {
      label: t("freeCount", { count: course.availableLessons }),
      icon: <Unlock className="size-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <Card
      className={cn(
        "max-w-4xl mx-auto overflow-hidden rounded-3xl border border-slate-200/70 bg-white p-6 md:p-8 shadow-[0_8px_30px_rgba(10,37,64,0.06)] cursor-pointer transition-shadow hover:shadow-md",
      )}
      onClick={onExplore}
    >
      <div className="grid gap-8 md:grid-cols-12 md:items-start">
        <div className="md:col-span-7 text-right">
          <p className="inline-flex items-center justify-end gap-1.5 rounded-full bg-brand-reviews-yellow/15 px-2.5 py-0.5 text-[10px] font-semibold text-brand-reviews-navy-deep uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-reviews-yellow" aria-hidden="true" />
            {courseBrowserT("curso")}
          </p>
          <h3 className="mt-2 text-h3 font-semibold text-brand-reviews-navy-deep">
            {course.title}
          </h3>
          {course.description ? (
            <p className="mt-3 line-clamp-2 text-small text-slate-600">
              {course.description}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            {metadata
              .filter((_, index) => !(index === 1 && course.availableLessons === 0))
              .map((item) => (
                <span
                  key={item.label}
                  className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 px-3 py-1.5 rounded-full text-xs font-medium"
                >
                  {item.icon}
                  {item.label}
                </span>
              ))}
          </div>
          <div className="mt-6 text-right">
            <Link
              href={`/courses#course-${course.id}`}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-6 py-3 font-bold transition-all duration-200",
                "bg-brand-reviews-yellow text-brand-reviews-navy-deep",
                "hover:-translate-y-0.5 hover:shadow-md",
              )}
            >
              <span>{t("viewCourse")}</span>
              <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="md:col-span-5">
          <div className="relative overflow-hidden rounded-2xl">
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={coverUrl}
                alt=""
                loading="lazy"
                decoding="async"
                className="aspect-video w-full rounded-2xl object-cover shadow-md ring-1 ring-slate-900/5 hover:scale-[1.02] transition-transform duration-300"
              />
            ) : (
              <div className="aspect-video w-full rounded-2xl bg-slate-100 flex items-center justify-center shadow-md ring-1 ring-slate-900/5">
                <BookOpen className="size-10 text-brand-reviews-navy-deep" aria-hidden="true" />
              </div>
            )}
            <span className="absolute -top-2 -left-2 rounded-full bg-brand-reviews-navy-deep px-2 py-0.5 text-[10px] font-bold text-white">
              {permitLetter(course.title)}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}

function permitLetter(title: string): string {
  const match = title.match(/\b(B|A|C|D|C\+E)\b/i);
  return match ? match[1].toUpperCase() : "B";
}

function ComingSoonCard({ permit }: { permit: string }) {
  const t = useTranslations("Public.courses");
  return (
    <Card className={cn(
      "mt-10 flex flex-col items-center gap-4 p-8 text-center sm:p-12 rounded-2xl border border-brand-border-hairline bg-brand-surface-white shadow-sm",
    )}>
      <span
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full bg-brand-section-tint text-brand-navy-deep"
      >
        <BookOpen className="size-5" />
      </span>
      <h3 className="text-h3 font-semibold text-brand-navy-deep">
        {t("comingSoon", { permit })}
      </h3>
      <p className="max-w-md text-small text-brand-text-muted-slate">
        {t("comingSoonNote")}
      </p>
    </Card>
  );
}

function EmptyCoursesCard() {
  const t = useTranslations("Public.courseBrowser");
  return (
    <Card className={cn(
      "mt-10 flex flex-col items-center gap-4 p-8 text-center sm:p-12 rounded-2xl border border-brand-border-hairline bg-brand-surface-white shadow-sm",
    )}>
      <span
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full bg-brand-section-tint text-brand-navy-deep"
      >
        <BookOpen className="size-5" />
      </span>
      <h3 className="text-h3 font-semibold text-brand-navy-deep">{t("emptyCourses")}</h3>
    </Card>
  );
}

function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-caption text-brand-text-muted-slate">
      {items.map((item, index) => (
        <Fragment key={`${item.label}-${index}`}>
          {index > 0 && (
            <span aria-hidden="true" className="text-brand-navy-deep/40">
              &rsaquo;
            </span>
          )}
          {item.href ? (
            <Link
              href={item.href}
              className="underline-offset-4 hover:text-brand-navy-deep hover:underline"
            >
              {item.label}
            </Link>
          ) : (
            <span className="text-brand-navy-deep">{item.label}</span>
          )}
        </Fragment>
      ))}
    </div>
  );
}

type CourseDrilldownProps = {
  course: CatalogCourse;
  permit: string;
  onClose: () => void;
  courseProgress: ReadonlyMap<string, { completed: number; total: number }>;
  lessonProgress: ReadonlyMap<string, LessonState>;
};

function CourseDrilldown({
  course,
  permit,
  onClose,
  courseProgress,
  lessonProgress,
}: CourseDrilldownProps) {
  const t = useTranslations("Public.courseBrowser");
  const learnBandT = useTranslations("Public.learnBand");
  const coursesT = useTranslations("Public.courses");
  const commonT = useTranslations("Common");
  const locale = useLocale();
  const [level, setLevel] = useState<DrillLevel>("course");
  const [lesson, setLesson] = useState<CatalogLesson | null>(null);

  const courseState = courseProgress.get(course.id);
  const coursePercent =
    courseState && courseState.total > 0
      ? Math.round((courseState.completed / courseState.total) * 100)
      : 0;
  const lessonState = lesson ? (lessonProgress.get(lesson.id) ?? null) : null;
  const lessonPercent = lessonState?.progressPercent ?? 0;

  const breadcrumbItems = useMemo(() => {
    const items: { label: string; href?: string }[] = [
      { label: permit, href: undefined },
      { label: t("curso"), href: undefined },
    ];
    if (level !== "course") items.push({ label: t("lecciones"), href: undefined });
    if (level === "episode" && lesson) items.push({ label: lesson.title, href: undefined });
    return items;
  }, [level, lesson, permit, t]);

  const handleBack = () => {
    if (level === "course") {
      onClose();
    } else if (level === "lessons") {
      setLevel("course");
    } else {
      setLevel("lessons");
      setLesson(null);
    }
  };

  return (
    <section id="course-drilldown" aria-labelledby="drilldown-title" className="mt-12">
      <div className="mb-6 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBack}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border border-brand-border-hairline bg-brand-surface-white px-3 py-1.5 text-small font-semibold text-brand-navy-deep",
            "hover:bg-brand-section-tint transition-colors",
          )}
          aria-label={level === "course" ? commonT("close") : commonT("previous")}
        >
          {level === "course" ? null : (
            <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
          )}
          <span>{level === "course" ? commonT("close") : commonT("previous")}</span>
        </button>
        <nav aria-label={commonT("breadcrumb")} className="flex items-center gap-1">
          <Breadcrumb items={breadcrumbItems} />
        </nav>
      </div>

      {level === "course" && (
        <>
          <h2 id="drilldown-title" className="text-h2 font-semibold text-brand-navy-deep">
            {t("curso")}
          </h2>
          <p className="mt-3 text-small text-brand-text-muted-slate">{course.description}</p>
          <div className="mt-8">
            <div className="mb-2 flex items-center justify-between gap-2 text-caption font-semibold text-brand-text-muted-slate">
              <span>{t("progressTitle")}</span>
              <span>{coursePercent}%</span>
            </div>
            <Progress
              value={coursePercent}
              aria-label={`${t("progressTitle")} — ${course.title}`}
              className="mt-2"
            />
            <p className="mt-3 text-caption text-brand-text-muted-slate">
              {t("courseProgress", {
                completed: courseState?.completed ?? 0,
                total: courseState?.total ?? 0,
              })}
            </p>
          </div>
          <div className="mt-10">
            <button
              type="button"
              onClick={() => setLevel("lessons")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border border-brand-border-hairline bg-brand-surface-white px-4 py-2 text-sm font-semibold text-brand-navy-deep",
                "hover:bg-brand-section-tint transition-colors",
              )}
            >
              <span>{t("lecciones")}</span>
              <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {level === "lessons" && (
        <>
          <h2 className="text-h2 font-semibold text-brand-navy-deep">{t("lecciones")}</h2>
          {course.lessons.length === 0 ? (
            <p className="mt-3 text-small text-brand-text-muted-slate">
              {coursesT("emptyLessons")}
            </p>
          ) : null}
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {course.lessons.map((lesson) => {
              const state = lessonProgress.get(lesson.id) ?? null;
              return (
                <LessonTile
                  key={lesson.id}
                  lesson={lesson}
                  state={state}
                  onSelect={() => {
                    setLesson(lesson);
                    setLevel("episode");
                  }}
                />
              );
            })}
          </ul>
        </>
      )}

      {level === "episode" && lesson && (
        <>
          <h2 className="text-h2 font-semibold text-brand-navy-deep">{lesson.title}</h2>
          <p className="mt-3 text-small text-brand-text-muted-slate">{lesson.description}</p>
          <div className="mt-8">
            <div className="mb-2 flex items-center justify-between gap-2 text-caption font-semibold text-brand-text-muted-slate">
              <span>{t("progressTitle")}</span>
              <span>{lessonPercent}%</span>
            </div>
            <Progress
              value={lessonPercent}
              aria-label={`${t("progressTitle")} — ${lesson.title}`}
              className="mt-2"
            />
          </div>
          <ul className="mt-8 divide-y divide-brand-border-hairline rounded-xl border border-brand-border-hairline bg-brand-surface-white">
            <EpisodeRow
              label={t("episodeLabel", { number: 1 })}
              lesson={lesson}
              state={lessonState}
            />
            <EpisodeRow
              label={
                <>
                  {t("vocabRow")}
                  {locale === "ar" ? (
                    <span lang="es" dir="ltr" className="ml-2">
                      &middot; {learnBandT("table.termVocab")}
                    </span>
                  ) : null}
                </>
              }
              lesson={lesson}
              state={lessonState}
            />
          </ul>
        </>
      )}
    </section>
  );
}

function LessonTile({
  lesson,
  state,
  onSelect,
}: {
  lesson: CatalogLesson;
  state: LessonState | null;
  onSelect: () => void;
}) {
  const t = useTranslations("Public.courseBrowser");
  const coursesT = useTranslations("Public.courses");
  const completed = state?.status === "COMPLETED";
  const inProgress = state?.status === "IN_PROGRESS";
  const coverUrl = lesson.thumbnailUrl ?? null;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex cursor-pointer flex-col overflow-hidden rounded-xl border border-brand-border-hairline bg-brand-surface-white transition-colors hover:border-brand-navy-deep/30",
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex size-full items-center justify-center bg-slate-100 text-brand-navy-deep"
          >
            <BookOpen className="size-10" />
          </div>
        )}
        {lesson.isFree ? (
          <span className="absolute start-3 top-3">
            <Badge variant="success">{coursesT("freeLabel")}</Badge>
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 p-4">
        <h4 className="line-clamp-1 text-body font-semibold text-brand-navy-deep">
          {lesson.title}
        </h4>
        {lesson.durationSeconds ? (
          <p className="text-caption text-brand-text-muted-slate">
            {formatDuration(lesson.durationSeconds)}
          </p>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-2">
          {completed ? (
            <Badge variant="success">{t("stateCompleted")}</Badge>
          ) : inProgress ? (
            <Badge variant="secondary">{t("stateResume")}</Badge>
          ) : null}
        </div>
      </div>
    </button>
  );
}

function EpisodeRow({
  label,
  lesson,
  state,
}: {
  label: React.ReactNode;
  lesson: CatalogLesson;
  state: LessonState | null;
}) {
  const t = useTranslations("Public.courseBrowser");
  const completed = state?.status === "COMPLETED";
  const inProgress = state?.status === "IN_PROGRESS";

  return (
    <li className="p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span dir="auto" className="text-small text-brand-navy-deep">
          {label}
        </span>
        {completed ? (
          <span className="flex items-center gap-1.5 font-semibold text-brand-emerald">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            {t("stateCompleted")}
          </span>
        ) : inProgress ? (
          <span className="font-semibold text-brand-emerald">{t("stateResume")}</span>
        ) : (
          <Link
            href={`/courses/${lesson.id}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "rounded-lg text-brand-navy-deep hover:bg-brand-section-tint",
            )}
          >
            {t("stateBegin")}
          </Link>
        )}
      </div>
    </li>
  );
}
