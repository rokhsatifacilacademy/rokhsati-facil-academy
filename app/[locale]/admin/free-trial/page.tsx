import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminFreeTrialManager } from "@/components/admin/admin-free-trial-manager";
import { getFreeTrialOverview } from "@/lib/data/free-trial";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.freeTrial");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminFreeTrialPage() {
  const [t, overview] = await Promise.all([
    getTranslations("Admin.freeTrial"),
    getFreeTrialOverview(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminFreeTrialManager
        freeLessons={overview.freeLessons}
        lockedLessons={overview.lockedLessons}
        publicFreeLessons={overview.publicFreeLessons}
      />
    </div>
  );
}
