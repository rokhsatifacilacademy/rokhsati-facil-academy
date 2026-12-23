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
import { cn } from "@/lib/utils";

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
    { key: "home", label: t("home"), href: `${homePath}#home` },
    { key: "reviews", label: t("opinions"), href: `${homePath}#reviews` },
    { key: "learn", label: t("learn"), href: `${homePath}#learn` },
    { key: "courses", label: t("courses"), href: coursesPath },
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
    <header
      className={cn(
        "sticky top-0 z-50 border-b border-brand-border-hairline bg-brand-surface-white shadow-xs backdrop-blur-md",
        "bg-brand-surface-white/95",
      )}
    >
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
        <nav
          aria-label={common("menu")}
          className={cn(
            "ms-4 hidden items-center gap-1 lg:flex",
            "text-brand-text-muted-slate",
          )}
        >
          {items.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={cn(
                "px-3 py-2 text-small font-medium transition-colors",
                "text-brand-text-muted-slate hover:text-brand-navy-deep",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-2">
          <LocaleSwitcher
            className={cn(
              "h-9 rounded-full border border-brand-border-hairline bg-brand-surface-white px-2.5",
              "text-brand-text-muted-slate hover:text-brand-navy-deep",
            )}
          />
          <Button
            asChild
            size="sm"
            className={cn(
              "hidden h-9 gap-1.5 px-3 sm:inline-flex",
              "rounded-xl bg-brand-navy-deep text-brand-surface-white shadow-sm",
              "hover:bg-brand-navy-deep-2 hover:shadow-md transition-colors",
            )}
          >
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
