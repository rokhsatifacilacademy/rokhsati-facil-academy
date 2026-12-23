import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminVocabularyManager } from "@/components/admin/admin-vocabulary-manager";
import { listAdminVocabulary, listVocabularyLessonOptions } from "@/lib/data/vocabulary";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.vocabulary");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminVocabularyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, vocabulary, lessons] = await Promise.all([
    getTranslations("Admin.vocabulary"),
    listAdminVocabulary({}),
    listVocabularyLessonOptions(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminVocabularyManager
        locale={locale}
        items={vocabulary.items}
        categories={vocabulary.categories}
        lessons={lessons}
      />
    </div>
  );
}
