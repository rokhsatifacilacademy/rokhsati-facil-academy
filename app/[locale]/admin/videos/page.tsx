import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminVideoLibrary } from "@/components/admin/admin-video-library";
import { listAdminLessons } from "@/lib/data/academy";
import { getLessonVideoMaxBytes } from "@/lib/supabase/storage";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.videos");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminVideosPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, lessons] = await Promise.all([getTranslations("Admin.videos"), listAdminLessons()]);
  const maxVideoBytes = getLessonVideoMaxBytes();

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminVideoLibrary locale={locale} lessons={lessons} maxVideoBytes={maxVideoBytes} />
    </div>
  );
}
