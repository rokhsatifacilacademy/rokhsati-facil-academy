import { getTranslations } from "next-intl/server";

import { AdminMobileNav, AdminNav } from "@/components/admin/admin-nav";
import { UserMenu } from "@/components/auth/user-menu";
import { BrandMark } from "@/components/layout/brand-mark";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Badge } from "@/components/ui/badge";
import { requireAdmin } from "@/lib/auth/guards";
import { readUnreadNotificationCount } from "@/lib/data/notifications";

export const instant = false;

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const user = await requireAdmin(locale);
  const t = await getTranslations("Admin");
  const brand = await getTranslations("Brand");
  const unreadCount = await readUnreadNotificationCount();

  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-e border-border bg-surface lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-border px-4">
          <BrandMark name={brand("name")} descriptor={brand("descriptor")} compact />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <AdminNav unreadCount={unreadCount} />
        </div>
        <div className="border-t border-border p-3">
          <div className="flex items-center gap-2.5 rounded-lg px-2 py-2">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-latin text-caption font-semibold text-primary-foreground"
            >
              {user.fullName.trim().charAt(0).toUpperCase() || "A"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-small font-semibold text-foreground">{user.fullName}</p>
              <p className="truncate text-caption text-muted-foreground" dir="ltr">
                {user.email}
              </p>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-surface">
          <div className="flex h-16 items-center gap-2 px-4 sm:px-6 lg:px-8">
            <AdminMobileNav
              unreadCount={unreadCount}
              adminName={user.fullName}
              adminEmail={user.email}
              locale={locale}
            />
            <div className="lg:hidden">
              <BrandMark name={brand("name")} descriptor={brand("descriptor")} compact />
            </div>
            <p className="hidden text-small font-semibold text-muted-foreground lg:block">
              {t("shell.title")}
            </p>
            <div className="ms-auto flex shrink-0 items-center gap-2">
              <Badge variant="secondary" className="hidden md:inline-flex">
                {t("shell.adminRole")}
              </Badge>
              <LocaleSwitcher />
              <UserMenu
                locale={locale}
                name={user.fullName}
                email={user.email}
                roleLabel={t("shell.adminRole")}
                accountHref="/admin/profile"
                accountLabel={t("nav.items.profile")}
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
          <div className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
