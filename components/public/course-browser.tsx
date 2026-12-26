"use client";

import { Fragment } from "react";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { ArrowRight, BookOpen, CheckCircle2, ChevronRight, Lock, Play, Unlock } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/format";
import type { CatalogCourse, CatalogLesson } from "@/lib/data/academy";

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
  const [isCourseOpen, setIsCourseOpen] = useState(false);

  const activeCourse = useMemo(
    () => courseForPermit(courses, activePermit),
    [courses, activePermit],
  );

  const selectPermit = useCallback((permit: string) => {
    setActivePermit(permit);
    setIsCourseOpen(false);
  }, []);

  const exploreT = useTranslations("Public.explore");

  return (
    <div className="mt-12">
      {!isCourseOpen && (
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
      )}

      {isCourseOpen && activeCourse ? (
        <CourseDrilldown
          course={activeCourse}
          permit={activePermit}
          onClose={() => setIsCourseOpen(false)}
          courseProgress={courseProgress}
          lessonProgress={lessonProgress}
        />
      ) : activeCourse ? (
        <FeaturedCourseCard course={activeCourse} onExplore={() => setIsCourseOpen(true)} />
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
            <button
              type="button"
              onClick={onExplore}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-6 py-3 font-bold transition-all duration-200",
                "bg-brand-reviews-yellow text-brand-reviews-navy-deep",
                "hover:-translate-y-0.5 hover:shadow-md",
              )}
            >
              <span>{t("viewCourse")}</span>
              <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
            </button>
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
  const coursesT = useTranslations("Public.courses");
  const commonT = useTranslations("Common");
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [expandedUnitIds, setExpandedUnitIds] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    for (const lesson of course.lessons) {
      if (lesson.unitId) {
        ids.add(lesson.unitId);
      }
    }
    return ids;
  });
  const [view, setView] = useState<"chapters" | "lessons">("chapters");

  const courseState = courseProgress.get(course.id);
  const totalLessons = course.lessons.length;
  const completedLessons = courseState?.completed ?? 0;
  const coursePercent = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  // Group lessons by unit (chapter)
  const unitsMap = useMemo(() => {
    const map = new Map<string, { code: string | null; title: string; lessons: CatalogLesson[] }>();

    for (const lesson of course.lessons) {
      if (lesson.unitId) {
        const entry =
          map.get(lesson.unitId) ??
          {
            code: lesson.unitCode ?? null,
            title: lesson.unitTitle ?? "",
            lessons: [],
          };
        entry.lessons.push(lesson);
        map.set(lesson.unitId, entry);
      }
      // Lessons without an assigned unit are not rendered as a chapter.
    }

    return map;
  }, [course.lessons]);

  const units = Array.from(unitsMap.entries());

  // Auto-resolve loading state after mount (course changes force remount via key prop)
  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 500);
    return () => clearTimeout(timer);
  }, []);

  const handleBack = () => {
    onClose();
  };

  const toggleUnit = (unitId: string) => {
    setExpandedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  };

  const isUnitExpanded = (unitId: string) => expandedUnitIds.has(unitId);

  const breadcrumbItems = useMemo(() => {
    const items: { label: string; href?: string }[] = [
      { label: permit, href: undefined },
      { label: t("curso"), href: undefined },
    ];
    if (view === "lessons") items.push({ label: t("lecciones"), href: undefined });
    return items;
  }, [view, permit, t]);

  if (isLoading) {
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
            aria-label={commonT("close")}
          >
            <span>{commonT("close")}</span>
          </button>
          <nav aria-label={commonT("breadcrumb")} className="flex items-center gap-1">
            <Breadcrumb
              items={[
                { label: permit, href: undefined },
                { label: t("curso"), href: undefined },
              ]}
            />
          </nav>
        </div>

        <div className="max-w-4xl mx-auto">
          <h2
            id="drilldown-title"
            className="text-h2 font-semibold text-brand-navy-deep animate-pulse bg-slate-200/80 rounded h-8 w-1/3"
          />
          <p className="mt-3 text-small text-brand-text-muted-slate animate-pulse bg-slate-200/80 rounded h-4 w-1/2" />

          <div className="mt-8">
            <div className="mb-2 flex items-center justify-between gap-2 text-caption font-semibold text-brand-text-muted-slate">
              <span className="animate-pulse bg-slate-200/80 rounded h-4 w-1/4" />
              <span className="animate-pulse bg-slate-200/80 rounded h-4 w-1/6" />
            </div>
            <div className="mt-2 h-2 bg-slate-200/80 rounded-full w-full animate-pulse" />
            <p className="mt-3 text-caption text-brand-text-muted-slate animate-pulse bg-slate-200/80 rounded h-4 w-1/3" />
          </div>

          <div className="mt-6 max-w-4xl space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-200/70 bg-white p-5 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="w-24 h-16 shrink-0 bg-slate-200/80 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-slate-200/80 rounded w-3/4" />
                    <div className="h-4 bg-slate-200/80 rounded w-1/2" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (units.length === 0) {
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
            aria-label={commonT("close")}
          >
            <span>{commonT("close")}</span>
          </button>
          <nav aria-label={commonT("breadcrumb")} className="flex items-center gap-1">
            <Breadcrumb
              items={[
                { label: permit, href: undefined },
                { label: t("curso"), href: undefined },
              ]}
            />
          </nav>
        </div>
        <div className="max-w-4xl mx-auto text-center">
          <h2 id="drilldown-title" className="text-h2 font-semibold text-brand-navy-deep">
            {course.title}
          </h2>
          <p className="mt-3 text-small text-brand-text-muted-slate">
            {coursesT("emptyLessons")}
          </p>
        </div>
      </section>
    );
  }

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
          aria-label={commonT("close")}
        >
          <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
          <span>{commonT("close")}</span>
        </button>
        <nav aria-label={commonT("breadcrumb")} className="flex items-center gap-1">
          <Breadcrumb items={breadcrumbItems} />
        </nav>
      </div>

      <div className="max-w-4xl mx-auto">
        <h2 id="drilldown-title" className="text-h2 font-semibold text-brand-navy-deep">
          {course.title}
        </h2>
        {course.description ? (
          <p className="mt-3 text-small text-brand-text-muted-slate">{course.description}</p>
        ) : null}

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
            {t("courseProgress", { completed: completedLessons, total: totalLessons })}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-between">
          {view === "chapters" ? (
            <button
              type="button"
              onClick={() => setView("lessons")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border border-brand-border-hairline bg-brand-surface-white px-4 py-2 text-sm font-semibold text-brand-navy-deep",
                "hover:bg-brand-section-tint transition-colors",
              )}
            >
              <span>{t("lecciones")}</span>
              <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setView("chapters")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border border-brand-border-hairline bg-brand-surface-white px-4 py-2 text-sm font-semibold text-brand-navy-deep",
                "hover:bg-brand-section-tint transition-colors",
              )}
            >
              <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
              <span>{t("curso")}</span>
            </button>
          )}
        </div>

        {view === "chapters" ? (
          <div className="mt-4 space-y-3">
            {units.map(([unitId, unit]) => {
              const isExpanded = isUnitExpanded(unitId);
              const unitCompleted =
                unit.lessons.length > 0 &&
                unit.lessons.every((l) => {
                  const state = lessonProgress.get(l.id);
                  return state?.status === "COMPLETED";
                });
              const unitCoverUrl = unit.lessons[0]?.unitThumbnailUrl ?? null;

              return (
                <div
                  key={unitId}
                  className="rounded-2xl border border-slate-200/70 bg-white shadow-[0_4px_20px_rgba(10,37,64,0.04)] overflow-hidden transition-all"
                >
                  <button
                    type="button"
                    onClick={() => toggleUnit(unitId)}
                    className="relative flex w-full items-center justify-center gap-4 px-5 py-4 bg-transparent border-none text-left hover:bg-slate-50/50 transition-colors focus-visible:outline-none"
                    aria-expanded={isExpanded}
                  >
                    {/* Left edge (RTL start): expand/collapse chevron */}
                    <div className="absolute left-5 flex items-center gap-2 text-xs text-slate-500 shrink-0">
                      {unitCompleted ? (
                        <CheckCircle2 className="size-4 text-brand-emerald" aria-hidden="true" />
                      ) : (
                        <ChevronRight
                          className={`size-4 text-brand-text-muted-slate transition-transform duration-200 ${isExpanded ? "rotate-90" : ""}`}
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    {/* Center: Unit image + title stacked or side-by-side */}
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 text-center">
                      {unitCoverUrl ? (
                        <img
                          src={unitCoverUrl}
                          alt=""
                          className="w-20 h-14 sm:w-24 sm:h-16 rounded-xl object-cover shadow-sm ring-1 ring-slate-900/5 shrink-0"
                        />
                      ) : null}
                      <div>
                        <h3 className="text-sm font-semibold text-brand-navy-deep leading-tight">
                          {unit.code ? `${unit.code}: ${unit.title}` : unit.title}
                        </h3>
                        <p className="text-xs text-brand-text-muted-slate">
                          {unit.lessons.length} {unit.lessons.length === 1 ? t("lessonSingular") : t("lessonPlural")}
                        </p>
                      </div>
                    </div>

                    {/* Right edge: visual balance spacer (keeps center perfectly centered) */}
                    <div className="absolute right-5 flex items-center gap-2 text-xs text-slate-500 shrink-0" />
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-100 divide-y divide-slate-100">
                      {unit.lessons.map((lesson) => {
                        const state = lessonProgress.get(lesson.id);
                        const isCompleted = state?.status === "COMPLETED";
                        const duration = lesson.durationSeconds
                          ? formatDuration(lesson.durationSeconds)
                          : null;
                        const lessonCoverUrl = lesson.thumbnailUrl ?? null;

                        return (
                          <Link
                            key={lesson.id}
                            href={`/courses/${lesson.id}`}
                            className={cn(
                              "flex items-center justify-between gap-4 px-4 py-3 border-none bg-transparent text-left hover:bg-slate-50/50 transition-colors focus-visible:outline-none",
                              isCompleted ? "bg-green-50/50" : "",
                            )}
                          >
                            <div className="flex items-center gap-4 flex-1 min-w-0">
                              <div className="flex-1 min-w-0">
                                <span className="block text-sm font-medium text-brand-navy-deep">
                                  {lesson.title}
                                </span>
                                {duration ? (
                                  <span className="block text-xs text-brand-text-muted-slate">
                                    {duration}
                                  </span>
                                ) : null}
                                <div className="mt-1 flex items-center gap-2">
                                  {lesson.isFree ? (
                                    <span
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFC400]/20 text-[#0A2540] text-[10px] font-semibold"
                                    >
                                      {coursesT("freeLabel")}
                                    </span>
                                  ) : (
                                    <Lock className="size-3.5 text-brand-text-muted-slate" aria-hidden="true" />
                                  )}
                                  <ChevronRight
                                    className="shrink-0 size-4 text-brand-text-muted-slate/50"
                                    aria-hidden="true"
                                  />
                                </div>
                              </div>
                            </div>
                            {lessonCoverUrl ? (
                              <div className="relative shrink-0 group">
                                <img
                                  src={lessonCoverUrl}
                                  alt=""
                                  className="w-28 sm:w-36 aspect-video rounded-lg object-cover shadow-sm ring-1 ring-slate-900/5"
                                />
                                {!lesson.isFree ? (
                                  <div className="absolute top-1 right-1 z-10 flex items-center justify-center w-5 h-5 rounded-full bg-[#0A2540]/80 text-white text-[10px] font-bold">
                                    <Lock className="size-3" aria-hidden="true" />
                                  </div>
                                ) : null}
                                {!lesson.isFree ? null : (
                                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Play className="size-5 text-white" aria-hidden="true" />
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="shrink-0 w-28 sm:w-36 aspect-video rounded-lg bg-slate-100 flex items-center justify-center text-brand-text-muted-slate/40">
                                <Play className="size-6" aria-hidden="true" />
                              </div>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-4">
            <h3 className="text-h3 font-semibold text-brand-navy-deep mb-4">
              {t("lecciones")}
            </h3>
            {course.lessons.length === 0 ? (
              <p className="text-small text-brand-text-muted-slate">
                {coursesT("emptyLessons")}
              </p>
            ) : (
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {course.lessons.map((lesson) => {
                  const state = lessonProgress.get(lesson.id) ?? null;
                  return (
                    <LessonTile
                      key={lesson.id}
                      lesson={lesson}
                      state={state}
                      onSelect={() => {
                        router.push(`/courses/${encodeURIComponent(lesson.id)}`);
                      }}
                    />
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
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
