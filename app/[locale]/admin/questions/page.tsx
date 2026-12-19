import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminQuestionsManager } from "@/components/admin/admin-questions-manager";
import { listLessonSelectOptions } from "@/lib/data/options";
import { listAdminQuestions } from "@/lib/data/questions";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.questions");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminQuestionsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, questions, lessons] = await Promise.all([
    getTranslations("Admin.questions"),
    listAdminQuestions(),
    listLessonSelectOptions(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminQuestionsManager
        locale={locale}
        items={questions.items}
        categories={questions.categories}
        lessons={lessons}
      />
    </div>
  );
}
