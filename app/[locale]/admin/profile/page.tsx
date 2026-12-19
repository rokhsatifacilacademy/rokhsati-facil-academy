import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { AdminProfileManager } from "@/components/admin/admin-profile-manager";
import { ChangePasswordForm } from "@/components/student/change-password-form";
import { Card } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/guards";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.profile");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminProfilePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const admin = await requireAdmin(locale);
  const t = await getTranslations("Admin.profile");

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <AdminProfileManager
        locale={locale}
        admin={{
          fullName: admin.fullName,
          email: admin.email,
          username: admin.username,
          preferredLanguage: admin.preferredLanguage,
          createdAt: admin.createdAt,
          lastLoginAt: admin.lastLoginAt,
        }}
      />

      <Card className="p-5 sm:p-6" id="security">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
          >
            <KeyRound className="size-5" />
          </span>
          <div>
            <h2 className="text-h3 font-semibold text-foreground">{t("security.title")}</h2>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("security.description")}
            </p>
          </div>
        </div>
        <div className="mt-5 max-w-xl">
          <ChangePasswordForm locale={locale} mustChange={admin.mustChangePassword} />
        </div>
      </Card>
    </div>
  );
}
