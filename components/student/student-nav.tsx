"use client";

import * as React from "react";
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Home,
  Menu,
  UserRound,
  type LucideIcon,
} from "lucide-react";

import { LogoutButton } from "@/components/auth/logout-button";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type StudentNavKey = "home" | "lessons" | "tests" | "progress" | "account";

type StudentNavItem = {
  key: StudentNavKey;
  href: string;
  label: string;
};

const ICONS: Record<StudentNavKey, LucideIcon> = {
  home: Home,
  lessons: BookOpen,
  tests: ClipboardCheck,
  progress: BarChart3,
  account: UserRound,
};

type StudentNavProps = {
  items: StudentNavItem[];
  label: string;
};

function isActive(pathname: string, href: string, key: StudentNavKey) {
  if (key === "home") {
    return (
      pathname === "/dashboard" ||
      pathname === "/dashboard/" ||
      pathname === "/student" ||
      pathname === "/student/"
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function StudentNav({ items, label }: StudentNavProps) {
  const pathname = usePathname();

  return (
    <nav aria-label={label} className="hidden items-center gap-1 lg:flex">
      {items.map((item) => {
        const Icon = ICONS[item.key];
        const active = isActive(pathname, item.href, item.key);

        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-small font-semibold transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

type StudentMobileNavProps = StudentNavProps & {
  locale: string;
  menuLabel: string;
  menuTitle: string;
  menuDescription: string;
  logoutLabel: string;
  loggingOutLabel: string;
};

function StudentMobileNav({
  items,
  label,
  locale,
  menuLabel,
  menuTitle,
  menuDescription,
  logoutLabel,
  loggingOutLabel,
}: StudentMobileNavProps) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={menuLabel}
          className="size-10 lg:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="start" className="p-5">
        <SheetHeader>
          <SheetTitle>{menuTitle}</SheetTitle>
          <SheetDescription>{menuDescription}</SheetDescription>
        </SheetHeader>
        <nav aria-label={label} className="mt-2">
          <ul className="flex flex-col gap-1">
            {items.map((item) => {
              const Icon = ICONS[item.key];
              const active = isActive(pathname, item.href, item.key);

              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-md px-3 text-body font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground hover:bg-muted",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <SheetFooter>
          <LogoutButton
            locale={locale}
            label={logoutLabel}
            pendingLabel={loggingOutLabel}
            variant="outline"
            className="w-full"
          />
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export { StudentMobileNav, StudentNav };
export type { StudentNavItem, StudentNavKey };
