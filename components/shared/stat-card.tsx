import * as React from "react";
import type { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type StatCardProps = {
  label: string;
  value: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "accent";
  className?: string;
};

function StatCard({
  label,
  value,
  description,
  icon: Icon,
  tone = "default",
  className,
}: StatCardProps) {
  return (
    <Card className={cn("p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-small font-medium break-words text-muted-foreground">{label}</p>
          <p className="mt-2 text-h2 font-semibold break-words text-foreground">{value}</p>
        </div>
        {Icon ? (
          <span
            aria-hidden="true"
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-lg",
              tone === "accent" ? "bg-accent text-accent-foreground" : "bg-secondary text-primary",
            )}
          >
            <Icon className="size-5" />
          </span>
        ) : null}
      </div>
      {description ? (
        <p className="mt-3 text-caption text-muted-foreground">{description}</p>
      ) : null}
    </Card>
  );
}

export { StatCard };
