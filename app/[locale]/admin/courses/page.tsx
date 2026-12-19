import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminCoursesManager } from "@/components/admin/admin-courses-manager";
import { listAdminCourses, listAdminLessons, listAdminUnits } from "@/lib/data/academy";
import { LESSON_THUMBNAIL_MAX_BYTES } from "@/lib/supabase/storage";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.courses");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminCoursesPage() {
  const [t, courses, units, lessons] = await Promise.all([
    getTranslations("Admin.coursesManager"),
    listAdminCourses(),
    listAdminUnits(),
    listAdminLessons(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminCoursesManager
        courses={courses}
        units={units}
        lessons={lessons}
        thumbnailMaxBytes={LESSON_THUMBNAIL_MAX_BYTES}
      />
    </div>
  );
}
