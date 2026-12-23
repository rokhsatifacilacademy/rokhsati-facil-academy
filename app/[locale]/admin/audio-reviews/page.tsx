import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import AdminAudioReviewsManager from "@/components/admin/admin-audio-reviews-manager";
import { listAdminAudioReviews } from "@/lib/data/audio-reviews";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.audioReviews");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminAudioReviewsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, items] = await Promise.all([
    getTranslations("Admin.audioReviews"),
    listAdminAudioReviews(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminAudioReviewsManager locale={locale} items={items} />
    </div>
  );
}
