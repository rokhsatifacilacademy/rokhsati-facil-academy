import type { Metadata } from "next";
import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { AdminStudentsManager } from "@/components/admin/admin-students-manager";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { listAdminStudents } from "@/lib/data/admin";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.studentsPage");

  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    robots: { index: false, follow: false },
  };
}

const ALLOWED_STATUSES = ["PENDING", "ACTIVE", "SUSPENDED", "INACTIVE"];

export default async function AdminStudentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string | string[]; status?: string | string[] }>;
}) {
  const { locale } = await params;
  const queryParams = await searchParams;
  const rawQuery = Array.isArray(queryParams.q) ? queryParams.q[0] : queryParams.q;
  const rawStatus = Array.isArray(queryParams.status) ? queryParams.status[0] : queryParams.status;
  const query = (rawQuery ?? "").trim().slice(0, 120);
  const status = rawStatus && ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : "";

  const t = await getTranslations("Admin");
  const studentsResult = await listAdminStudents({ query, status });
  const hasFilters = Boolean(query || status);

  return (
    <div className="flex flex-col gap-8">
      <header className="max-w-3xl">
        <p className="text-overline font-semibold text-primary uppercase">
          {t("studentsPage.eyebrow")}
        </p>
        <h1 className="mt-2 text-h1 font-semibold text-foreground">{t("studentsPage.title")}</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">
          {t("studentsPage.description")}
        </p>
      </header>

      <Card className="p-5">
        <form
          method="get"
          className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_14rem_auto] lg:items-end"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="admin-search">{t("dashboard.searchLabel")}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="admin-search"
                name="q"
                type="search"
                defaultValue={query}
                placeholder={t("dashboard.searchPlaceholder")}
                maxLength={120}
                className="ps-10"
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="admin-status">{t("dashboard.statusFilterLabel")}</Label>
            <select
              id="admin-status"
              name="status"
              defaultValue={status}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
            >
              <option value="">{t("dashboard.allStatuses")}</option>
              <option value="PENDING">{t("status.pending")}</option>
              <option value="ACTIVE">{t("status.active")}</option>
              <option value="SUSPENDED">{t("status.suspended")}</option>
              <option value="INACTIVE">{t("status.inactive")}</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={buttonVariants({ variant: "default" })}>
              <Search aria-hidden="true" />
              <span>{t("dashboard.applyFilters")}</span>
            </button>
            {hasFilters ? (
              <Link href="/admin/students" className={buttonVariants({ variant: "ghost" })}>
                {t("dashboard.clearFilters")}
              </Link>
            ) : null}
          </div>
        </form>
        <p className="mt-3 text-caption text-muted-foreground" role="status">
          {hasFilters
            ? t("dashboard.resultsFiltered", { count: studentsResult.students.length })
            : t("dashboard.resultsCount", { count: studentsResult.students.length })}
        </p>
      </Card>

      <AdminStudentsManager locale={locale} students={studentsResult.students} />
    </div>
  );
}
