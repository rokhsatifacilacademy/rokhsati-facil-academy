import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { BrandMark } from "@/components/layout/brand-mark";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { MobileNav } from "@/components/layout/mobile-nav";
import { WorkspaceSidebar, type WorkspaceSidebarItem } from "@/components/layout/workspace-sidebar";
import { Badge } from "@/components/ui/badge";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Preview.meta");

  return {
    title: t("title"),
    description: t("description"),
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function PreviewLayout({ children }: { children: React.ReactNode }) {
  const tSidebar = await getTranslations("Preview.sidebar");
  const tPreview = await getTranslations("Preview");
  const tBrand = await getTranslations("Brand");
  const tCommon = await getTranslations("Common");

  const items: WorkspaceSidebarItem[] = [
    { key: "overview", icon: "overview", label: tSidebar("overview"), href: "#overview" },
    {
      key: "foundations",
      icon: "foundations",
      label: tSidebar("foundations"),
      href: "#foundations",
    },
    { key: "controls", icon: "controls", label: tSidebar("controls"), href: "#controls" },
    { key: "overlays", icon: "overlays", label: tSidebar("overlays"), href: "#overlays" },
    { key: "data", icon: "data", label: tSidebar("data"), href: "#data" },
    { key: "forms", icon: "forms", label: tSidebar("forms"), href: "#forms" },
    { key: "patterns", icon: "patterns", label: tSidebar("patterns"), href: "#patterns" },
  ];

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <WorkspaceSidebar
        items={items}
        label={tSidebar("label")}
        description={tPreview("noindexNote")}
        trackSections
        className="sticky top-0 hidden h-dvh lg:flex"
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-surface">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <div className="lg:hidden">
              <MobileNav
                items={items.map(({ label, href }) => ({ label, href }))}
                label={tCommon("openMenu")}
                title={tBrand("name")}
                description={tSidebar("label")}
                triggerClassName="size-11"
              />
            </div>
            <BrandMark
              name={tBrand("name")}
              descriptor={tBrand("descriptor")}
              compact
              className="min-w-0"
            />
            <Badge variant="outline" className="hidden sm:inline-flex">
              {tPreview("badge")}
            </Badge>
            <div className="ms-auto flex shrink-0 items-center gap-2">
              <LocaleSwitcher />
            </div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-8 outline-none sm:px-6 lg:px-8 lg:py-10"
        >
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>

        <footer className="mt-auto border-t border-border px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-caption text-muted-foreground">{tPreview("noindexNote")}</p>
            <p className="text-caption text-muted-foreground">{tBrand("descriptor")}</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
