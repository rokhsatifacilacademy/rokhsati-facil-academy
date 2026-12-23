"use client";

import * as React from "react";
import { Check, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ArabicText, LtrText, SpanishText } from "@/components/shared/bilingual-text";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

type LocaleSwitcherProps = {
  className?: string;
};

const LOCALE_SHORT_KEYS: Record<Locale, "arabicShort" | "spanishShort" | "frenchShort"> = {
  ar: "arabicShort",
  es: "spanishShort",
  fr: "frenchShort",
};

function LocaleSwitcher({ className }: LocaleSwitcherProps) {
  const t = useTranslations("LocaleSwitcher");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const switchLocale = (nextLocale: Locale) => {
    if (nextLocale === locale) {
      return;
    }

    /*
     * Keep the logical pathname, query string, and hash. Locale is the only
     * change, so cookies and server-side attempt state are untouched.
     */
    const href = `${pathname}${window.location.search}${window.location.hash}`;

    startTransition(() => {
      router.replace(href, { locale: nextLocale });
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn("h-9 gap-1.5 px-2.5", isPending && "opacity-60", className)}
        >
          <Languages className="size-4" aria-hidden="true" />
          <span className="sr-only">{t("label")}: </span>
          <span className="font-latin text-caption font-semibold">
            {t(LOCALE_SHORT_KEYS[locale])}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuLabel>{t("label")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={locale === "ar"} onSelect={() => switchLocale("ar")}>
          <span className="flex size-4 items-center justify-center" aria-hidden="true">
            {locale === "ar" ? <Check className="size-4" /> : null}
          </span>
          <ArabicText>{t("arabicNative")}</ArabicText>
          <span className="ms-auto font-latin text-caption text-muted-foreground">
            {t("arabicShort")}
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={locale === "es"} onSelect={() => switchLocale("es")}>
          <span className="flex size-4 items-center justify-center" aria-hidden="true">
            {locale === "es" ? <Check className="size-4" /> : null}
          </span>
          <SpanishText>{t("spanishNative")}</SpanishText>
          <span className="ms-auto font-latin text-caption text-muted-foreground">
            {t("spanishShort")}
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={locale === "fr"} onSelect={() => switchLocale("fr")}>
          <span className="flex size-4 items-center justify-center" aria-hidden="true">
            {locale === "fr" ? <Check className="size-4" /> : null}
          </span>
          <LtrText lang="fr">{t("frenchNative")}</LtrText>
          <span className="ms-auto font-latin text-caption text-muted-foreground">
            {t("frenchShort")}
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { LocaleSwitcher };
