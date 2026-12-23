import { getTranslations } from "next-intl/server";

import { UserMenu } from "@/components/auth/user-menu";
import { BrandMark } from "@/components/layout/brand-mark";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import {
  StudentMobileNav,
  StudentNav,
  type StudentNavItem,
} from "@/components/student/student-nav";
import { requireStudent } from "@/lib/auth/guards";
import { resolveLocale } from "@/lib/locale";

export default async function StudentShell({
  children,
  locale: rawLocale,
  nextPath,
}: {
  children: React.ReactNode;
  locale: string;
  nextPath: string;
}) {
  const locale = resolveLocale(rawLocale);
  const user = await requireStudent(locale, nextPath);
  const t = await getTranslations("Student");
  const brand = await getTranslations("Brand");

  const items: StudentNavItem[] = [
    { key: "home", href: "/dashboard", label: t("nav.home") },
    { key: "lessons", href: "/student/lessons", label: t("nav.lessons") },
    { key: "tests", href: "/student/tests", label: t("nav.tests") },
    { key: "progress", href: "/student/progress", label: t("nav.progress") },
    { key: "account", href: "/student/account", label: t("nav.account") },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="container-page flex h-16 items-center gap-2 sm:gap-3">
          <div className="lg:hidden">
            <StudentMobileNav
              items={items}
              label={t("nav.label")}
              locale={locale}
              menuLabel={t("shell.openMenu")}
              menuTitle={t("shell.menuTitle")}
              menuDescription={t("shell.menuDescription")}
              logoutLabel={t("shell.logout")}
              loggingOutLabel={t("shell.loggingOut")}
            />
          </div>
          <BrandMark name={brand("name")} descriptor={brand("descriptor")} compact />
          <StudentNav items={items} label={t("nav.label")} />
          <div className="ms-auto flex shrink-0 items-center gap-2">
            <LocaleSwitcher />
            <UserMenu
              locale={locale}
              name={user.fullName}
              email={user.email}
              roleLabel={t("shell.studentRole")}
              accountHref="/student/account"
              accountLabel={t("nav.account")}
              labels={{
                menu: t("shell.profileMenu"),
                signedInAs: t("shell.signedInAs", { name: user.fullName }),
                logout: t("shell.logout"),
                loggingOut: t("shell.loggingOut"),
              }}
            />
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <div className="container-page py-8 sm:py-10">{children}</div>
      </main>
    </div>
  );
}
