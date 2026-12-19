"use client";

import * as React from "react";
import { LogOut } from "lucide-react";

import { logoutAction } from "@/app/actions/auth";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type LogoutButtonProps = {
  locale: string;
  label: string;
  pendingLabel: string;
  className?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  showIcon?: boolean;
};

function LogoutButton({
  locale,
  label,
  pendingLabel,
  className,
  variant = "outline",
  size = "default",
  showIcon = true,
}: LogoutButtonProps) {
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
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleLogout}
      disabled={isPending}
      aria-busy={isPending}
      className={cn(className)}
    >
      {showIcon ? <LogOut className="flip-in-rtl" aria-hidden="true" /> : null}
      <span>{isPending ? pendingLabel : label}</span>
    </Button>
  );
}

export { LogoutButton };
