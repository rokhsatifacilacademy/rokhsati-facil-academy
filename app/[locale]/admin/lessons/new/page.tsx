import type { Metadata } from "next";
import { ArrowLeft, FolderOpen } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { AdminLessonForm } from "@/components/admin/admin-lesson-form";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { listAdminCourses, listAdminUnits } from "@/lib/data/academy";
import { cn } from "@/lib/utils";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.lessons");

  return {
    title: t("metaNewTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminNewLessonPage({
  searchParams,
}: {
  searchParams?: Promise<{ course?: string | string[]; unit?: string | string[] }>;
}) {
  const t = await getTranslations("Admin.lessons");
  const resolvedParams = searchParams ? await searchParams : {};
  const rawCourse = Array.isArray(resolvedParams.course)
    ? resolvedParams.course[0]
    : resolvedParams.course;
  const rawUnit = Array.isArray(resolvedParams.unit) ? resolvedParams.unit[0] : resolvedParams.unit;
  const [courses, units] = await Promise.all([listAdminCourses(), listAdminUnits()]);
  const defaultCourseId = courses.some((course) => course.id === rawCourse)
    ? rawCourse
    : courses[0]?.id;
  const defaultUnitId =
    rawUnit && units.some((unit) => unit.id === rawUnit && unit.courseId === defaultCourseId)
      ? rawUnit
      : "";

  if (courses.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <Link
            href="/admin/lessons"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2")}
          >
            <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
            <span>{t("form.backToList")}</span>
          </Link>
        </div>
        <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <FolderOpen className="size-5" />
          </span>
          <h1 className="text-h2 font-semibold text-foreground">{t("form.noCoursesTitle")}</h1>
          <p className="max-w-md text-small text-muted-foreground">{t("form.noCoursesBody")}</p>
          <Link href="/admin/courses" className={buttonVariants({})}>
            {t("form.goToCourses")}
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/admin/lessons"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ms-2")}
        >
          <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
          <span>{t("form.backToList")}</span>
        </Link>
      </div>

      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("form.createTitle")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("form.createDescription")}</p>
      </header>

      <AdminLessonForm
        mode="create"
        courses={courses.map((course) => ({ id: course.id, title: course.title }))}
        units={units.map((unit) => ({ id: unit.id, courseId: unit.courseId, title: unit.title }))}
        defaultCourseId={defaultCourseId}
        defaultUnitId={defaultUnitId}
      />
    </div>
  );
}
