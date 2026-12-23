import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminSettingsManager } from "@/components/admin/admin-settings-manager";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getAcademySettings } from "@/lib/data/site";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.settings");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminSettingsPage() {
  const [t, settings] = await Promise.all([
    getTranslations("Admin.settings"),
    getAcademySettings(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
          <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
          <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
        </div>
        <Link
          href="/admin/content"
          className={`${buttonVariants({ variant: "outline" })} shrink-0 self-start`}
        >
          {t("editContent")}
        </Link>
      </header>

      <AdminSettingsManager settings={settings} />
    </div>
  );
}
