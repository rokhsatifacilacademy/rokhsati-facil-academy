import Link from "next/link";
import { LayoutDashboard, LogIn } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { BrandMark } from "@/components/layout/brand-mark";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Button } from "@/components/ui/button";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth/session";

async function PublicHeader() {
  const t = await getTranslations("Public.nav");
  const brand = await getTranslations("Brand");
  const common = await getTranslations("Common");
  const locale = (await getLocale()) as Locale;
  const user = await getCurrentUser();
  const homePath = getPathname({ href: "/", locale });
  const loginPath = getPathname({ href: "/login", locale });
  const dashboardPath = getPathname({
    href: user?.role === "ADMIN" ? "/admin" : "/dashboard",
    locale,
  });
  const coursesPath = getPathname({ href: "/courses", locale });

  const items = [
    { key: "home", label: t("home"), href: homePath },
    { key: "courses", label: t("courses"), href: coursesPath },
    { key: "freeTrial", label: t("freeTrial"), href: `${homePath}#trial` },
    { key: "opinions", label: t("opinions"), href: `${homePath}#opinions` },
  ];

  const action = user
    ? {
        kind: "dashboard" as const,
        label: t("dashboard"),
        href: dashboardPath,
        icon: "dashboard" as const,
      }
    : {
        kind: "login" as const,
        label: t("login"),
        href: loginPath,
        icon: "login" as const,
      };

  const ActionIcon = action.kind === "dashboard" ? LayoutDashboard : LogIn;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface">
      <div className="container-page flex h-16 items-center gap-3">
        <div className="flex min-w-0 items-center gap-2 lg:hidden">
          <MobileNav
            items={items.map(({ label, href }) => ({ label, href }))}
            label={common("openMenu")}
            title={brand("name")}
            description={brand("tagline")}
            action={{ label: action.label, href: action.href, kind: action.kind }}
          />
        </div>
        <BrandMark name={brand("name")} descriptor={brand("descriptor")} compact />
        <nav aria-label={common("menu")} className="ms-4 hidden items-center gap-1 lg:flex">
          {items.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className="rounded-md px-3 py-2 text-small font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-2">
          <LocaleSwitcher />
          <Button asChild size="sm" className="hidden h-9 gap-1.5 px-3 sm:inline-flex">
            <Link href={action.href}>
              <ActionIcon className="flip-in-rtl" aria-hidden="true" />
              <span>{action.label}</span>
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

export { PublicHeader };
