import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminUsersManager } from "@/components/admin/admin-users-manager";
import { getActiveAdmin } from "@/lib/auth/guards";
import { listUserRoles } from "@/lib/services/roles";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.users");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminUsersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const [t, users, admin] = await Promise.all([
    getTranslations("Admin.users"),
    listUserRoles(),
    getActiveAdmin(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminUsersManager locale={locale} users={users} currentUserId={admin?.id ?? ""} />
    </div>
  );
}
