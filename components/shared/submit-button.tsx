"use client";

import * as React from "react";
import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";

import { Button, type ButtonProps } from "@/components/ui/button";

type SubmitButtonProps = ButtonProps & {
  pendingLabel: string;
  children: React.ReactNode;
  pendingIcon?: boolean;
};

function SubmitButton({
  pendingLabel,
  children,
  pendingIcon = true,
  disabled,
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending} {...props}>
      {pending && pendingIcon ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
      <span>{pending ? pendingLabel : children}</span>
    </Button>
  );
}

export { SubmitButton };
