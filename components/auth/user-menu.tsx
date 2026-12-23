"use client";

import * as React from "react";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { logoutAction } from "@/app/actions/auth";
import { LtrText } from "@/components/shared/bilingual-text";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";

type UserMenuProps = {
  locale: string;
  name: string;
  email: string;
  roleLabel: string;
  accountHref?: "/student/account" | "/admin/profile";
  accountLabel?: string;
  labels: {
    menu: string;
    signedInAs: string;
    logout: string;
    loggingOut: string;
  };
};

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "R"
  );
}

function UserMenu({
  locale,
  name,
  email,
  roleLabel,
  accountHref,
  accountLabel,
  labels,
}: UserMenuProps) {
  const t = useTranslations("Common");
  const [isPending, startTransition] = React.useTransition();

  const handleLogout = () => {
    if (isPending) return;
    const formData = new FormData();
    formData.set("locale", locale);
    startTransition(async () => {
      await logoutAction(formData);
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10 gap-2 px-2.5"
          aria-label={labels.menu}
        >
          <span
            aria-hidden="true"
            className="flex size-7 items-center justify-center rounded-full bg-primary font-latin text-caption font-semibold text-primary-foreground"
          >
            {getInitials(name)}
          </span>
          <span className="hidden max-w-36 truncate text-small font-semibold sm:inline">
            {name}
          </span>
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60">
        <DropdownMenuLabel className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-muted-foreground">{roleLabel}</span>
          <span className="truncate text-small font-semibold text-foreground">{name}</span>
          <LtrText lang="en" className="truncate text-caption font-normal text-muted-foreground">
            {email}
          </LtrText>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {accountHref && accountLabel ? (
          <DropdownMenuItem asChild>
            <Link href={accountHref} className="cursor-pointer">
              <UserRound aria-hidden="true" />
              <span>{accountLabel}</span>
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          variant="destructive"
          disabled={isPending}
          onSelect={(event) => {
            event.preventDefault();
            handleLogout();
          }}
        >
          <LogOut className="flip-in-rtl" aria-hidden="true" />
          <span>{isPending ? labels.loggingOut : labels.logout}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">
          {t("signedInAs", { name })}
        </DropdownMenuLabel>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export { UserMenu };
