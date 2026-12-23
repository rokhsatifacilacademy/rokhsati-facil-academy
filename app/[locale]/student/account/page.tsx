import type { Metadata } from "next";
import { KeyRound, ShieldAlert, ShieldCheck, UserRound } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { ChangePasswordForm } from "@/components/student/change-password-form";
import { LtrText } from "@/components/shared/bilingual-text";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireStudent } from "@/lib/auth/guards";
import { formatDate, formatDateTime } from "@/lib/format";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Student.meta");

  return {
    title: t("account"),
    robots: { index: false, follow: false },
  };
}

export default async function StudentAccountPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const user = await requireStudent(locale);
  const t = await getTranslations("Student.account");

  const statusLabel =
    user.status === "ACTIVE"
      ? t("statusActive")
      : user.status === "PENDING"
        ? t("statusPending")
        : t("statusSuspended");

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">{t("description")}</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <UserRound className="size-5" />
            </span>
            <h2 className="text-h3 font-semibold text-foreground">{t("infoTitle")}</h2>
          </div>

          <dl className="mt-5 divide-y divide-border border-t border-border">
            <div className="grid gap-1 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-small font-medium text-muted-foreground">{t("fullName")}</dt>
              <dd className="text-body font-semibold break-words text-foreground">
                {user.fullName}
              </dd>
            </div>
            <div className="grid gap-1 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-small font-medium text-muted-foreground">{t("email")}</dt>
              <dd className="min-w-0 text-body font-semibold break-all text-foreground">
                <LtrText lang="en" dir="ltr">
                  {user.email}
                </LtrText>
              </dd>
            </div>
            <div className="grid gap-1 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-small font-medium text-muted-foreground">{t("username")}</dt>
              <dd className="text-body font-semibold break-words text-foreground">
                {user.username ? (
                  <LtrText lang="en" dir="ltr">
                    {user.username}
                  </LtrText>
                ) : (
                  <span className="font-normal text-muted-foreground">{t("noUsername")}</span>
                )}
              </dd>
            </div>
            <div className="grid gap-1 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-small font-medium text-muted-foreground">{t("status")}</dt>
              <dd>
                <Badge variant={user.status === "ACTIVE" ? "success" : "warning"}>
                  {statusLabel}
                </Badge>
              </dd>
            </div>
            <div className="grid gap-1 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-small font-medium text-muted-foreground">{t("enrolledAt")}</dt>
              <dd className="text-body text-foreground">{formatDate(user.createdAt, locale)}</dd>
            </div>
            <div className="grid gap-1 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-small font-medium text-muted-foreground">{t("lastLogin")}</dt>
              <dd className="text-body text-foreground">
                {user.lastLoginAt ? formatDateTime(user.lastLoginAt, locale) : t("never")}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <KeyRound className="size-5" />
            </span>
            <h2 className="text-h3 font-semibold text-foreground">{t("securityTitle")}</h2>
          </div>
          <p className="mt-2 text-small text-muted-foreground">{t("securityDescription")}</p>

          {user.mustChangePassword ? (
            <div
              role="status"
              className="border-warning-border mt-5 flex items-start gap-3 rounded-lg border bg-warning-soft p-4 text-small text-foreground"
            >
              <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
              <div>
                <p className="font-semibold">{t("passwordNoticeTitle")}</p>
                <p className="mt-1 text-muted-foreground">{t("passwordNoticeBody")}</p>
              </div>
            </div>
          ) : (
            <p className="mt-5 flex items-start gap-2 rounded-lg border border-border bg-background p-3.5 text-small text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
              <span>{t("securityNote")}</span>
            </p>
          )}

          <div className="mt-5">
            <ChangePasswordForm locale={locale} mustChange={user.mustChangePassword} />
          </div>
        </Card>
      </div>
    </div>
  );
}
