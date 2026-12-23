import * as React from "react";
import { CircleX, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type ErrorStateProps = {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  action?: React.ReactNode;
  className?: string;
};

function ErrorState({
  title,
  description,
  icon: Icon = CircleX,
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start gap-3 rounded-xl border border-destructive-border bg-destructive-soft p-5 text-start",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-destructive"
        >
          <Icon className="size-5" />
        </span>
        <div>
          <p className="text-body font-semibold text-foreground">{title}</p>
          {description ? (
            <p className="mt-1 text-small text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </div>
      {action ? <div className="ps-12">{action}</div> : null}
    </div>
  );
}

export { ErrorState };
