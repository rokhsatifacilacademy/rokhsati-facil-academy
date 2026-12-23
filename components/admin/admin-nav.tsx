"use client";

import * as React from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  ClipboardList,
  Film,
  FolderOpen,
  Gift,
  GraduationCap,
  HelpCircle,
  Languages,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  Mic,
  Settings,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type AdminNavKey =
  | "overview"
  | "students"
  | "courses"
  | "videos"
  | "audioReviews"
  | "vocabulary"
  | "questions"
  | "quizzes"
  | "simulator"
  | "results"
  | "freeTrial"
  | "content"
  | "notifications"
  | "settings"
  | "profile";

const ITEMS: Array<{ key: AdminNavKey; href: string; icon: LucideIcon; match?: string[] }> = [
  { key: "overview", href: "/admin", icon: LayoutDashboard },
  { key: "students", href: "/admin/students", icon: UsersRound },
  {
    key: "courses",
    href: "/admin/courses",
    icon: FolderOpen,
    match: ["/admin/courses", "/admin/lessons"],
  },
  { key: "videos", href: "/admin/videos", icon: Film },
  { key: "audioReviews", href: "/admin/audio-reviews", icon: Mic },
  { key: "vocabulary", href: "/admin/vocabulary", icon: Languages },
  { key: "questions", href: "/admin/questions", icon: HelpCircle },
  { key: "quizzes", href: "/admin/quizzes", icon: ClipboardList },
  { key: "simulator", href: "/admin/simulator", icon: GraduationCap },
  { key: "results", href: "/admin/results", icon: BarChart3 },
  { key: "freeTrial", href: "/admin/free-trial", icon: Gift },
  { key: "content", href: "/admin/content", icon: LayoutTemplate },
  { key: "notifications", href: "/admin/notifications", icon: Bell },
  { key: "settings", href: "/admin/settings", icon: Settings },
  { key: "profile", href: "/admin/profile", icon: UserRound },
];

function isActive(pathname: string, item: (typeof ITEMS)[number]) {
  if (item.key === "overview") {
    return pathname === "/admin" || pathname === "/admin/";
  }
  const prefixes = item.match ?? [item.href];
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

type NavListProps = {
  unreadCount: number;
  onNavigate?: () => void;
};

function NavList({ unreadCount, onNavigate }: NavListProps) {
  const t = useTranslations("Admin.nav");
  const pathname = usePathname();

  return (
    <nav aria-label={t("label")} className="flex flex-col gap-0.5">
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item);

        return (
          <Link
            key={item.key}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-small font-medium transition-colors",
              active
                ? "bg-secondary text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{t(`items.${item.key}`)}</span>
            {item.key === "notifications" && unreadCount > 0 ? (
              <span
                aria-label={t("unreadBadge", { count: unreadCount })}
                className="inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 py-0.5 font-latin text-caption font-semibold text-accent-foreground"
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

function AdminNav({ unreadCount, className }: { unreadCount: number; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <NavList unreadCount={unreadCount} />
    </div>
  );
}

function AdminMobileNav({
  unreadCount,
  adminName,
  adminEmail,
  locale,
}: {
  unreadCount: number;
  adminName: string;
  adminEmail: string;
  locale: string;
}) {
  const t = useTranslations("Admin.nav");
  const shell = useTranslations("Admin.shell");
  const [open, setOpen] = React.useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={t("openMenu")}
          className="inline-flex size-10 items-center justify-center rounded-md border border-border bg-surface text-foreground transition-colors hover:bg-muted lg:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </SheetTrigger>
      <SheetContent side="start" className="w-[min(19rem,88vw)] gap-0 p-0">
        <SheetHeader className="border-b border-border p-4">
          <SheetTitle>{shell("title")}</SheetTitle>
          <SheetDescription>{shell("label")}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-3">
          <NavList unreadCount={unreadCount} onNavigate={() => setOpen(false)} />
        </div>
        <div className="border-t border-border p-4">
          <p className="truncate text-small font-semibold text-foreground">{adminName}</p>
          <p className="truncate text-caption text-muted-foreground" dir="ltr">
            {adminEmail}
          </p>
          <LogoutButton locale={locale} className="mt-3 w-full" size="sm" />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function LogoutButton({
  locale,
  className,
  size = "default",
}: {
  locale: string;
  className?: string;
  size?: "default" | "sm";
}) {
  const t = useTranslations("Admin.shell");
  const [pending, startTransition] = React.useTransition();

  const handleLogout = () => {
    if (pending) return;
    const formData = new FormData();
    formData.set("locale", locale);
    startTransition(async () => {
      const { logoutAction } = await import("@/app/actions/auth");
      await logoutAction(formData);
    });
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={pending}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-md border border-border bg-surface px-3 font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60",
        size === "sm" ? "h-9 text-small" : "h-10 text-small",
        className,
      )}
    >
      <LogOut className="flip-in-rtl size-4" aria-hidden="true" />
      <span>{pending ? t("loggingOut") : t("logout")}</span>
    </button>
  );
}

export { AdminNav, AdminMobileNav };
export type { AdminNavKey };
