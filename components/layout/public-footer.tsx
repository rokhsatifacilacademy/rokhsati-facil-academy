import Link from "next/link";
import { io } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";

import { BrandMark } from "@/components/layout/brand-mark";
import { WhatsAppIcon } from "@/components/shared/whatsapp-icon";
import { buttonVariants } from "@/components/ui/button";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { buildAcademyWhatsAppUrl } from "@/lib/config";
import { cn } from "@/lib/utils";

async function PublicFooter() {
  const [t, brand] = await Promise.all([
    getTranslations("Public.footer"),
    getTranslations("Brand"),
  ]);
  const locale = (await getLocale()) as Locale;
  const homePath = getPathname({ href: "/", locale });
  const coursesPath = getPathname({ href: "/courses", locale });
  const whatsappUrl = buildAcademyWhatsAppUrl();

  // The copyright year is request-time data, so read it after marking the render dynamic.
  await io();
  const year = new Date().getFullYear();

  const navigation = [
    { key: "home", label: t("home"), href: homePath },
    { key: "courses", label: t("courses"), href: coursesPath },
    { key: "freeTrial", label: t("freeTrial"), href: `${homePath}#trial` },
  ];
  const resources = [{ key: "faq", label: t("faq"), href: `${homePath}#faq` }];

  return (
    <footer className="border-t border-border bg-surface">
      <div className="container-page grid gap-10 py-12 sm:py-14 md:grid-cols-[minmax(0,1.5fr)_minmax(0,0.75fr)_minmax(0,0.75fr)]">
        <div className="max-w-sm">
          <BrandMark name={brand("name")} descriptor={brand("descriptor")} />
          <p className="mt-4 text-small text-muted-foreground">{t("note")}</p>
          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "whatsapp", size: "sm" }), "mt-5")}
            >
              <WhatsAppIcon />
              <span>{t("whatsappCta")}</span>
            </a>
          ) : null}
        </div>

        <nav aria-label={t("navigationTitle")}>
          <h2 className="text-overline font-semibold text-muted-foreground uppercase">
            {t("navigationTitle")}
          </h2>
          <ul className="mt-4 space-y-2.5">
            {navigation.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className="rounded-sm text-small text-muted-foreground transition-colors hover:text-foreground"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={t("resourcesTitle")}>
          <h2 className="text-overline font-semibold text-muted-foreground uppercase">
            {t("resourcesTitle")}
          </h2>
          <ul className="mt-4 space-y-2.5">
            {resources.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className="rounded-sm text-small text-muted-foreground transition-colors hover:text-foreground"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            {whatsappUrl ? (
              <li>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-sm text-small text-muted-foreground transition-colors hover:text-foreground"
                >
                  <WhatsAppIcon className="size-3.5" />
                  <span>{t("contact")}</span>
                </a>
              </li>
            ) : null}
          </ul>
        </nav>
      </div>

      <div className="border-t border-border">
        <div className="container-page flex flex-col gap-2 py-5 text-caption text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>{t("copyright", { year })}</p>
          <p>{t("languageNote")}</p>
        </div>
      </div>
    </footer>
  );
}

export { PublicFooter };
