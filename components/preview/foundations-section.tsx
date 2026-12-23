import { getTranslations } from "next-intl/server";

import { PreviewSection } from "@/components/preview/section";
import { cn } from "@/lib/utils";

const colorTokens = [
  { key: "primary", swatch: "bg-primary", token: "--primary" },
  { key: "secondary", swatch: "bg-brand-navy-2", token: "--brand-navy-2" },
  { key: "accent", swatch: "bg-accent", token: "--accent" },
  { key: "background", swatch: "bg-background", token: "--background" },
  { key: "surface", swatch: "bg-surface", token: "--surface" },
  { key: "text", swatch: "bg-foreground", token: "--foreground" },
  { key: "muted", swatch: "bg-muted-foreground", token: "--muted-foreground" },
  { key: "border", swatch: "bg-border", token: "--border" },
] as const;

export async function FoundationsSection() {
  const t = await getTranslations("Preview.foundations");

  const typeRows = [
    {
      key: "display",
      meta: "display",
      content: (
        <p className="text-h1 font-semibold text-foreground sm:text-display">{t("typeDisplay")}</p>
      ),
    },
    {
      key: "heading",
      meta: "h2",
      content: <p className="text-h2 font-semibold text-foreground">{t("typeHeading")}</p>,
    },
    {
      key: "body",
      meta: "body",
      content: <p className="text-body text-foreground">{t("typeBody")}</p>,
    },
    {
      key: "small",
      meta: "small",
      content: <p className="text-small text-muted-foreground">{t("typeSmall")}</p>,
    },
    {
      key: "arabic",
      meta: "ar · Cairo",
      content: (
        <p lang="ar" dir="rtl" className="font-arabic text-body-lg text-foreground">
          {t("typeArabicSample")}
        </p>
      ),
    },
    {
      key: "spanish",
      meta: "es · Plus Jakarta Sans",
      content: (
        <p lang="es" dir="ltr" className="font-latin text-body-lg text-foreground">
          {t("typeSpanishSample")}
        </p>
      ),
    },
  ];

  return (
    <PreviewSection
      id="foundations"
      eyebrow={t("eyebrow")}
      title={t("title")}
      description={t("description")}
    >
      <div className="grid gap-5">
        <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <h3 className="text-h3 font-semibold text-foreground">{t("colorsTitle")}</h3>
          <p className="mt-1 text-small text-muted-foreground">{t("colorsDescription")}</p>
          <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {colorTokens.map((color) => (
              <li key={color.key}>
                <span
                  aria-hidden="true"
                  className={cn("block h-14 w-full rounded-md border border-border", color.swatch)}
                />
                <p className="mt-2 text-small font-medium text-foreground">
                  {t(`colors.${color.key}`)}
                </p>
                <code
                  dir="ltr"
                  className="mt-0.5 block text-start font-latin text-caption text-muted-foreground"
                >
                  {color.token}
                </code>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <h3 className="text-h3 font-semibold text-foreground">{t("typeTitle")}</h3>
          <p className="mt-1 text-small text-muted-foreground">{t("typeDescription")}</p>
          <dl className="mt-5 divide-y divide-border overflow-hidden rounded-lg border border-border">
            {typeRows.map((row) => (
              <div
                key={row.key}
                className="grid gap-2 bg-background px-4 py-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-baseline sm:gap-4 sm:px-5"
              >
                <dt
                  dir="ltr"
                  className="font-latin text-caption font-semibold text-muted-foreground"
                >
                  {row.meta}
                </dt>
                <dd className="min-w-0">{row.content}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <h3 className="text-h3 font-semibold text-foreground">{t("spacingTitle")}</h3>
          <p className="mt-1 text-small text-muted-foreground">{t("spacingDescription")}</p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-caption font-medium text-muted-foreground">{t("spacingLabel")}</p>
              <div className="mt-3 rounded-lg border border-dashed border-border bg-surface p-6">
                <div aria-hidden="true" className="h-8 rounded-md bg-secondary" />
              </div>
              <code
                dir="ltr"
                className="mt-2 block text-start font-latin text-caption text-muted-foreground"
              >
                p-6 · gap-6
              </code>
            </div>

            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-caption font-medium text-muted-foreground">{t("radiusLabel")}</p>
              <div aria-hidden="true" className="mt-3 flex items-center gap-3">
                <span className="h-10 flex-1 rounded-md border border-border bg-surface" />
                <span className="h-10 flex-1 rounded-lg border border-border bg-surface" />
                <span className="h-10 flex-1 rounded-xl border border-border bg-surface" />
              </div>
              <code
                dir="ltr"
                className="mt-2 block text-start font-latin text-caption text-muted-foreground"
              >
                rounded-md · rounded-lg · rounded-xl
              </code>
            </div>

            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-caption font-medium text-muted-foreground">{t("shadowLabel")}</p>
              <div className="mt-3 flex items-center gap-4">
                <div
                  aria-hidden="true"
                  className="h-14 flex-1 rounded-lg border border-border bg-surface shadow-sm"
                />
                <div
                  aria-hidden="true"
                  className="h-14 flex-1 rounded-lg border border-border bg-surface shadow-md"
                />
              </div>
              <code
                dir="ltr"
                className="mt-2 block text-start font-latin text-caption text-muted-foreground"
              >
                shadow-sm · shadow-md
              </code>
            </div>

            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-caption font-medium text-muted-foreground">{t("focusLabel")}</p>
              <button
                type="button"
                className="mt-3 block w-full rounded-lg border border-transparent bg-primary p-3 text-start text-primary-foreground"
              >
                <span className="block text-caption">{t("focusDescription")}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </PreviewSection>
  );
}
