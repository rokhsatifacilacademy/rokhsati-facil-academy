import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Ellipsis } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type PaginationLabels = {
  label: string;
  previous: string;
  next: string;
  pageOf: (page: number, total: number) => string;
  goToPage: (page: number) => string;
};

type PaginationProps = {
  page: number;
  totalPages: number;
  hrefForPage: (page: number) => string;
  labels: PaginationLabels;
  className?: string;
};

type PageItem = number | "ellipsis-start" | "ellipsis-end";

function getPageItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const items: PageItem[] = [1];

  if (page > 3) {
    items.push("ellipsis-start");
  }

  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);

  for (let current = start; current <= end; current += 1) {
    items.push(current);
  }

  if (page < totalPages - 2) {
    items.push("ellipsis-end");
  }

  items.push(totalPages);

  return items;
}

function Pagination({ page, totalPages, hrefForPage, labels, className }: PaginationProps) {
  const currentPage = Math.min(Math.max(page, 1), Math.max(totalPages, 1));
  const items = getPageItems(currentPage, totalPages);

  return (
    <nav
      aria-label={labels.label}
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <p className="text-caption text-muted-foreground">{labels.pageOf(currentPage, totalPages)}</p>
      <ul className="flex flex-wrap items-center gap-1">
        <li>
          {currentPage > 1 ? (
            <Link
              href={hrefForPage(currentPage - 1)}
              aria-label={labels.previous}
              className={cn(buttonVariants({ variant: "outline", size: "icon" }), "size-9")}
            >
              <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          ) : (
            <span
              role="link"
              aria-disabled="true"
              aria-label={labels.previous}
              className={cn(
                buttonVariants({ variant: "outline", size: "icon" }),
                "size-9 opacity-50",
              )}
            >
              <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            </span>
          )}
        </li>

        {items.map((item) => {
          if (typeof item !== "number") {
            return (
              <li key={item} aria-hidden="true">
                <span className="flex size-9 items-center justify-center text-muted-foreground">
                  <Ellipsis className="size-4" />
                </span>
              </li>
            );
          }

          const isCurrent = item === currentPage;

          return (
            <li key={item}>
              <Link
                href={hrefForPage(item)}
                aria-label={labels.goToPage(item)}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  buttonVariants({ variant: isCurrent ? "default" : "outline", size: "icon" }),
                  "size-9 text-small",
                )}
              >
                {item}
              </Link>
            </li>
          );
        })}

        <li>
          {currentPage < totalPages ? (
            <Link
              href={hrefForPage(currentPage + 1)}
              aria-label={labels.next}
              className={cn(buttonVariants({ variant: "outline", size: "icon" }), "size-9")}
            >
              <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          ) : (
            <span
              role="link"
              aria-disabled="true"
              aria-label={labels.next}
              className={cn(
                buttonVariants({ variant: "outline", size: "icon" }),
                "size-9 opacity-50",
              )}
            >
              <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}

export { Pagination };
export type { PaginationLabels };
