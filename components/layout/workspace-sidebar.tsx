"use client";

import * as React from "react";
import {
  Blocks,
  ClipboardCheck,
  LayoutDashboard,
  MessageSquare,
  Palette,
  SlidersHorizontal,
  Table2,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

type SidebarIconName =
  "overview" | "foundations" | "controls" | "overlays" | "data" | "forms" | "patterns";

const iconMap: Record<SidebarIconName, LucideIcon> = {
  overview: LayoutDashboard,
  foundations: Palette,
  controls: SlidersHorizontal,
  overlays: MessageSquare,
  data: Table2,
  forms: ClipboardCheck,
  patterns: Blocks,
};

type WorkspaceSidebarItem = {
  key: string;
  label: string;
  href: string;
  icon?: SidebarIconName;
};

type WorkspaceSidebarProps = {
  items: WorkspaceSidebarItem[];
  label: string;
  description?: string;
  activeKey?: string;
  trackSections?: boolean;
  footer?: React.ReactNode;
  className?: string;
};

function WorkspaceSidebar({
  items,
  label,
  description,
  activeKey,
  trackSections = false,
  footer,
  className,
}: WorkspaceSidebarProps) {
  const [currentKey, setCurrentKey] = React.useState(activeKey ?? items[0]?.key ?? "");

  React.useEffect(() => {
    if (!trackSections) {
      return;
    }

    const elements = items
      .map((item) =>
        item.href.startsWith("#") ? document.getElementById(item.href.slice(1)) : null,
      )
      .filter((element): element is HTMLElement => element !== null);

    if (elements.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (visible) {
          setCurrentKey(visible.target.id);
        }
      },
      { rootMargin: "-20% 0px -65% 0px", threshold: [0, 0.25, 0.5, 1] },
    );

    elements.forEach((element) => observer.observe(element));

    return () => observer.disconnect();
  }, [items, trackSections]);

  return (
    <aside
      className={cn(
        "flex w-64 shrink-0 flex-col gap-6 border-e border-border bg-surface px-4 py-6",
        className,
      )}
    >
      <div className="px-2">
        <p className="text-overline font-semibold text-muted-foreground uppercase">{label}</p>
        {description ? (
          <p className="mt-2 text-caption text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <nav aria-label={label}>
        <ul className="flex flex-col gap-1">
          {items.map((item) => {
            const Icon = iconMap[item.icon ?? "overview"];
            const isActive = item.key === currentKey;

            return (
              <li key={item.key}>
                <a
                  href={item.href}
                  onClick={() => setCurrentKey(item.key)}
                  aria-current={isActive ? "location" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-small font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
      {footer ? <div className="mt-auto border-t border-border pt-4">{footer}</div> : null}
    </aside>
  );
}

export { WorkspaceSidebar };
export type { WorkspaceSidebarItem, SidebarIconName };
