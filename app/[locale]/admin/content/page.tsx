import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminContentManager } from "@/components/admin/admin-content-manager";
import { getSiteContent } from "@/lib/data/site";
import { formatDateTime } from "@/lib/format";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.content");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminContentPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, content] = await Promise.all([
    getTranslations("Admin.content"),
    getSiteContent(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
        <p className="mt-3 text-caption text-muted-foreground">
          {content.updatedAt
            ? t("lastUpdated", { date: formatDateTime(content.updatedAt, locale) })
            : t("neverUpdated")}
        </p>
      </header>

      <AdminContentManager content={content} />
    </div>
  );
}
