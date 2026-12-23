import { getLocale, getTranslations } from "next-intl/server";

import { Pagination } from "@/components/shared/pagination";
import { getPathname } from "@/i18n/navigation";

const TOTAL_PAGES = 4;

function parsePage(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(value ?? "1", 10);

  if (!Number.isFinite(parsed)) {
    return 1;
  }

  return Math.min(Math.max(parsed, 1), TOTAL_PAGES);
}

export async function PaginationDemo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const page = parsePage(params.page);

  const t = await getTranslations("Preview.data");
  const pagination = await getTranslations("Pagination");
  const locale = await getLocale();

  const hrefForPage = (target: number) => {
    const pathname = getPathname({
      locale,
      href: {
        pathname: "/preview",
        query: { page: String(target) },
      },
    });

    return `${pathname}#data`;
  };

  return (
    <div className="grid gap-4">
      <p className="text-small font-medium text-foreground">
        {t("paginationPageLabel", {
          page: String(page),
          total: String(TOTAL_PAGES),
        })}
      </p>
      <Pagination
        page={page}
        totalPages={TOTAL_PAGES}
        hrefForPage={hrefForPage}
        labels={{
          label: pagination("label"),
          previous: pagination("previous"),
          next: pagination("next"),
          pageOf: (current, total) =>
            pagination("pageOf", {
              page: String(current),
              total: String(total),
            }),
          goToPage: (target) => pagination("goToPage", { page: String(target) }),
        }}
      />
      <p className="text-caption text-muted-foreground">{t("paginationNote")}</p>
    </div>
  );
}
