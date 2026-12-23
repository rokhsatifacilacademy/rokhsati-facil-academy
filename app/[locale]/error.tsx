"use client";

import { useEffect } from "react";
import { ArrowLeft, CircleX } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("ErrorPage");

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex flex-1 items-center justify-center px-4 py-16 outline-none"
    >
      <div
        role="alert"
        className="w-full max-w-lg rounded-xl border border-border bg-surface p-8 text-center"
      >
        <span
          aria-hidden="true"
          className="mx-auto flex size-11 items-center justify-center rounded-full bg-destructive-soft text-destructive"
        >
          <CircleX className="size-5" />
        </span>
        <h1 className="mt-4 text-h2 font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-2 text-body text-muted-foreground">{t("description")}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Button type="button" onClick={() => retry()}>
            {t("retry")}
          </Button>
          <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {t("backHome")}
          </Link>
        </div>
      </div>
    </main>
  );
}
