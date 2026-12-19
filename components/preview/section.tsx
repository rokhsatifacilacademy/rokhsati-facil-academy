import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type PreviewSectionProps = {
  id: string;
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
};

export function PreviewSection({
  id,
  eyebrow,
  title,
  description,
  children,
  className,
}: PreviewSectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("scroll-mt-24 border-t border-border pt-10", className)}
    >
      <p className="text-overline font-semibold text-muted-foreground uppercase">{eyebrow}</p>
      <h2 id={`${id}-title`} className="mt-2 text-h2 font-semibold text-foreground">
        {title}
      </h2>
      {description ? (
        <p className="mt-3 max-w-2xl text-body text-muted-foreground">{description}</p>
      ) : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}
