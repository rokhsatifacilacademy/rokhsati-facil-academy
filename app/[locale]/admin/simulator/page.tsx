import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminSimulatorManager } from "@/components/admin/admin-simulator-manager";
import { listAdminQuestions } from "@/lib/data/questions";
import {
  listAdminSimulationAttempts,
  listAdminSimulations,
} from "@/lib/data/simulations";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.simulator");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminSimulatorPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [t, simulations, questions, attempts] = await Promise.all([
    getTranslations("Admin.simulator"),
    listAdminSimulations(),
    listAdminQuestions(),
    listAdminSimulationAttempts({ limit: 100 }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminSimulatorManager
        locale={locale}
        simulations={simulations}
        questions={questions.items.map((question) => ({
          id: question.id,
          prompt: question.prompt,
          category: question.category,
          difficulty: question.difficulty,
          isPublished: question.isPublished,
        }))}
        attempts={attempts}
      />
    </div>
  );
}
