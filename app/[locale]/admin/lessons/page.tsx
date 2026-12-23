import type { Metadata } from "next";
import { BookOpen, Plus, Search } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { AdminLessonsTable } from "@/components/admin/admin-lessons-table";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { listAdminCourses, listAdminLessons } from "@/lib/data/academy";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.lessons");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

function firstValue(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").trim();
}

export default async function AdminLessonsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string | string[];
    course?: string | string[];
    access?: string | string[];
    status?: string | string[];
  }>;
}) {
  const { locale } = await params;
  const queryParams = await searchParams;

  const query = firstValue(queryParams.q).slice(0, 120);
  const rawCourse = firstValue(queryParams.course);
  const rawAccess = firstValue(queryParams.access).toUpperCase();
  const rawStatus = firstValue(queryParams.status).toUpperCase();

  const access = rawAccess === "FREE" || rawAccess === "LOCKED" ? rawAccess : "";
  const status = rawStatus === "PUBLISHED" || rawStatus === "DRAFT" ? rawStatus : "";

  const [courses, t] = await Promise.all([listAdminCourses(), getTranslations("Admin.lessons")]);

  const courseId = courses.some((course) => course.id === rawCourse) ? rawCourse : "";
  const lessons = await listAdminLessons({
    query: query || undefined,
    courseId: courseId || undefined,
    access: access || undefined,
    status: status || undefined,
  });

  const hasFilters = Boolean(query || courseId || access || status);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-3xl">
          <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
          <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
          <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
        </div>
        <Link href="/admin/lessons/new" className={`${buttonVariants({})} shrink-0 self-start`}>
          <Plus aria-hidden="true" />
          <span>{t("createButton")}</span>
        </Link>
      </header>

      <Card className="p-5">
        <form
          method="get"
          className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_auto] lg:items-end"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="lesson-search">{t("searchLabel")}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="lesson-search"
                name="q"
                type="search"
                defaultValue={query}
                placeholder={t("searchPlaceholder")}
                maxLength={120}
                className="ps-10"
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="lesson-filter-course">{t("courseFilterLabel")}</Label>
            <select
              id="lesson-filter-course"
              name="course"
              defaultValue={courseId}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
            >
              <option value="">{t("allCourses")}</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="lesson-filter-access">{t("accessFilterLabel")}</Label>
            <select
              id="lesson-filter-access"
              name="access"
              defaultValue={access}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
            >
              <option value="">{t("allAccess")}</option>
              <option value="FREE">{t("access.free")}</option>
              <option value="LOCKED">{t("access.locked")}</option>
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="lesson-filter-status">{t("statusFilterLabel")}</Label>
            <select
              id="lesson-filter-status"
              name="status"
              defaultValue={status}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
            >
              <option value="">{t("allStatuses")}</option>
              <option value="PUBLISHED">{t("publication.published")}</option>
              <option value="DRAFT">{t("publication.draft")}</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={buttonVariants({})}>
              <Search aria-hidden="true" />
              <span>{t("applyFilters")}</span>
            </button>
            {hasFilters ? (
              <Link href="/admin/lessons" className={buttonVariants({ variant: "ghost" })}>
                {t("clearFilters")}
              </Link>
            ) : null}
          </div>
        </form>
        <p
          className="mt-3 flex items-center gap-2 text-caption text-muted-foreground"
          role="status"
        >
          <BookOpen className="size-4 shrink-0" aria-hidden="true" />
          <span>
            {hasFilters
              ? t("resultsFiltered", { count: lessons.length })
              : t("resultsCount", { count: lessons.length })}
          </span>
        </p>
      </Card>

      <AdminLessonsTable locale={locale} lessons={lessons} hasFilters={hasFilters} />
    </div>
  );
}
