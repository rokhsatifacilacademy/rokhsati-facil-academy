import { ArrowLeft, Component, Globe, Languages, Layers } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { ControlsSection } from "@/components/preview/controls-section";
import { DataSection } from "@/components/preview/data-section";
import { FoundationsSection } from "@/components/preview/foundations-section";
import { FormsSection } from "@/components/preview/forms-section";
import { OverlayDemos } from "@/components/preview/overlay-demos";
import { PatternsSection } from "@/components/preview/patterns-section";
import { PreviewSection } from "@/components/preview/section";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export default async function PreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getTranslations("Preview");
  const tInventory = await getTranslations("Preview.inventory");
  const tOverlays = await getTranslations("Preview.overlays");
  const tCommon = await getTranslations("Common");

  const stats = [
    {
      key: "locales",
      icon: Globe,
      label: tInventory("locales"),
      value: tInventory("localesValue"),
    },
    {
      key: "directions",
      icon: Languages,
      label: tInventory("directions"),
      value: tInventory("directionsValue"),
    },
    {
      key: "primitives",
      icon: Component,
      label: tInventory("primitives"),
      value: tInventory("primitivesValue"),
      tone: "accent" as const,
    },
    {
      key: "sections",
      icon: Layers,
      label: tInventory("sections"),
      value: tInventory("sectionsValue"),
    },
  ];

  return (
    <div className="flex flex-col gap-12">
      <section id="overview" className="grid scroll-mt-24 gap-8">
        <PageHeader
          breadcrumbs={
            <Breadcrumbs
              label={tCommon("breadcrumb")}
              items={[{ label: tCommon("home"), href: "/" }, { label: tCommon("preview") }]}
            />
          }
          eyebrow={t("badge")}
          title={t("title")}
          description={t("description")}
          actions={
            <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
              {t("backToLanding")}
            </Link>
          }
        />

        <div>
          <div className="max-w-2xl">
            <p className="text-overline font-semibold text-primary uppercase">
              {tInventory("eyebrow")}
            </p>
            <h2 className="mt-2 text-h3 font-semibold text-foreground sm:text-h2">
              {tInventory("title")}
            </h2>
            <p className="mt-2 text-small text-muted-foreground">{tInventory("description")}</p>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 lg:grid-cols-4">
            {stats.map((stat) => (
              <StatCard
                key={stat.key}
                label={stat.label}
                value={stat.value}
                icon={stat.icon}
                tone={stat.tone}
              />
            ))}
          </div>
        </div>
      </section>

      <FoundationsSection />
      <ControlsSection />

      <PreviewSection
        id="overlays"
        eyebrow={tOverlays("eyebrow")}
        title={tOverlays("title")}
        description={tOverlays("description")}
      >
        <OverlayDemos />
      </PreviewSection>

      <DataSection searchParams={searchParams} />
      <FormsSection />
      <PatternsSection />
    </div>
  );
}
