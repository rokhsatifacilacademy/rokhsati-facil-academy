"use client";

import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";

type DemoActionButtonProps = {
  label: string;
  message: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
};

export function DemoActionButton({
  label,
  message,
  variant = "default",
  size = "default",
}: DemoActionButtonProps) {
  return (
    <Button type="button" variant={variant} size={size} onClick={() => toast(message)}>
      {label}
    </Button>
  );
}
