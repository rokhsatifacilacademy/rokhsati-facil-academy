"use client";

import * as React from "react";
import { LayoutDashboard, LogIn, Menu } from "lucide-react";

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
import { cn } from "@/lib/utils";

type MobileNavItem = {
  label: string;
  href: string;
};

type MobileNavAction = {
  label: string;
  href: string;
  kind?: "login" | "dashboard";
};

type MobileNavProps = {
  items: MobileNavItem[];
  label: string;
  title: string;
  description?: string;
  action?: MobileNavAction;
  /** @deprecated Use `action` instead. */
  login?: MobileNavAction;
  footer?: React.ReactNode;
  triggerClassName?: string;
};

function MobileNav({
  items,
  label,
  title,
  description,
  action,
  login,
  footer,
  triggerClassName,
}: MobileNavProps) {
  const [open, setOpen] = React.useState(false);
  const primaryAction = action ?? login;
  const ActionIcon = primaryAction?.kind === "dashboard" ? LayoutDashboard : LogIn;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          className={cn("size-10", triggerClassName)}
        >
          <Menu className="size-5" aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="start" className="bg-background p-5">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        <nav aria-label={label} className="mt-2">
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center rounded-md px-3 text-body font-medium text-foreground transition-colors hover:bg-muted"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {primaryAction || footer ? (
          <SheetFooter>
            {primaryAction ? (
              <Button asChild className="w-full">
                <a href={primaryAction.href} onClick={() => setOpen(false)}>
                  <ActionIcon className="flip-in-rtl" aria-hidden="true" />
                  <span>{primaryAction.label}</span>
                </a>
              </Button>
            ) : null}
            {footer}
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

export { MobileNav };
export type { MobileNavAction, MobileNavItem };
