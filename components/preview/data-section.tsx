import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { DemoActionButton } from "@/components/preview/demo-action-button";
import { PaginationDemo } from "@/components/preview/pagination-demo";
import { PreviewSection } from "@/components/preview/section";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

type ComponentCategory = "controls" | "overlay" | "data" | "layout";

type ComponentRow = {
  id: string;
  name: string;
  category: ComponentCategory;
};

const componentRows: ComponentRow[] = [
  { id: "button", name: "Button", category: "controls" },
  { id: "input", name: "Input", category: "controls" },
  { id: "select", name: "Select", category: "controls" },
  { id: "textarea", name: "Textarea", category: "controls" },
  { id: "dialog", name: "Dialog", category: "overlay" },
  { id: "dropdown-menu", name: "DropdownMenu", category: "overlay" },
  { id: "tooltip", name: "Tooltip", category: "overlay" },
  { id: "toast", name: "Toast", category: "overlay" },
  { id: "confirm-dialog", name: "ConfirmDialog", category: "overlay" },
  { id: "skeleton", name: "Skeleton", category: "controls" },
  { id: "progress", name: "Progress", category: "controls" },
  { id: "empty-state", name: "EmptyState", category: "data" },
  { id: "error-state", name: "ErrorState", category: "data" },
  { id: "stat-card", name: "StatCard", category: "data" },
  { id: "data-table", name: "DataTable", category: "data" },
  { id: "pagination", name: "Pagination", category: "data" },
  { id: "breadcrumbs", name: "Breadcrumbs", category: "data" },
  { id: "page-header", name: "PageHeader", category: "data" },
  { id: "workspace-sidebar", name: "WorkspaceSidebar", category: "layout" },
  { id: "mobile-nav", name: "MobileNav", category: "layout" },
  { id: "locale-switcher", name: "LocaleSwitcher", category: "layout" },
];

function PaginationFallback({ loadingLabel }: { loadingLabel: string }) {
  return (
    <div role="status" aria-busy="true" className="grid gap-4">
      <Skeleton className="h-4 w-40" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-9 w-64" />
      </div>
      <span className="sr-only">{loadingLabel}</span>
    </div>
  );
}

export async function DataSection({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getTranslations("Preview.data");
  const common = await getTranslations("Common");

  const categoryLabel: Record<ComponentCategory, string> = {
    controls: t("tableCategoryControls"),
    overlay: t("tableCategoryOverlay"),
    data: t("tableCategoryData"),
    layout: t("tableCategoryLayout"),
  };

  const columns: DataTableColumn<ComponentRow>[] = [
    {
      key: "component",
      header: t("tableComponent"),
      cell: (row) => (
        <span lang="en" dir="ltr" className="font-latin font-medium whitespace-nowrap">
          {row.name}
        </span>
      ),
    },
    {
      key: "category",
      header: t("tableCategory"),
      cell: (row) => categoryLabel[row.category],
    },
    {
      key: "direction",
      header: t("tableDirection"),
      cell: () => t("tableDirectionBoth"),
    },
    {
      key: "status",
      header: t("tableStatus"),
      cell: () => <Badge variant="success">{t("tableStatusReady")}</Badge>,
    },
  ];

  return (
    <PreviewSection
      id="data"
      eyebrow={t("eyebrow")}
      title={t("title")}
      description={t("description")}
    >
      <div className="grid gap-5">
        <Card>
          <CardHeader>
            <CardTitle>{t("tableTitle")}</CardTitle>
            <CardDescription>{t("tableDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={columns}
              rows={componentRows}
              getRowKey={(row) => row.id}
              caption={t("tableCaption")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("paginationTitle")}</CardTitle>
            <CardDescription>{t("paginationDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<PaginationFallback loadingLabel={common("loading")} />}>
              <PaginationDemo searchParams={searchParams} />
            </Suspense>
          </CardContent>
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <div>
              <h3 className="text-h3 font-semibold text-foreground">{t("emptyTitle")}</h3>
              <p className="mt-1 text-small text-muted-foreground">{t("emptyDescription")}</p>
            </div>
            <EmptyState
              title={t("emptyHeading")}
              description={t("emptyBody")}
              action={<DemoActionButton label={t("emptyAction")} message={t("emptyToast")} />}
              className="flex-1"
            />
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <h3 className="text-h3 font-semibold text-foreground">{t("errorTitle")}</h3>
              <p className="mt-1 text-small text-muted-foreground">{t("errorDescription")}</p>
            </div>
            <ErrorState
              title={t("errorHeading")}
              description={t("errorBody")}
              action={
                <DemoActionButton
                  label={t("errorAction")}
                  message={t("errorToast")}
                  variant="outline"
                />
              }
              className="flex-1"
            />
          </div>
        </div>
      </div>
    </PreviewSection>
  );
}
