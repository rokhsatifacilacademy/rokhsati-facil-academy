import { getTranslations } from "next-intl/server";

import { PreviewSection } from "@/components/preview/section";
import { ArabicText, SpanishText } from "@/components/shared/bilingual-text";

export async function PatternsSection() {
  const t = await getTranslations("Preview.patterns");

  return (
    <PreviewSection
      id="patterns"
      eyebrow={t("eyebrow")}
      title={t("title")}
      description={t("description")}
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <article className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <p className="text-caption font-semibold text-muted-foreground uppercase">
            {t("vocabularyTitle")}
          </p>
          <p className="mt-1 text-small text-muted-foreground">{t("vocabularyDescription")}</p>

          <div className="mt-5 rounded-lg border border-border bg-background p-5">
            <p className="text-caption font-medium text-muted-foreground">{t("termLabel")}</p>
            <p
              lang="es"
              dir="ltr"
              className="mt-1 font-latin text-h2 font-semibold tracking-tight text-primary"
            >
              {t("term")}
            </p>
            <p className="mt-2 text-small text-muted-foreground">
              <span className="font-medium text-foreground">{t("pronunciationLabel")}: </span>
              <SpanishText>{t("pronunciation")}</SpanishText>
            </p>
          </div>

          <dl className="mt-4 grid gap-4">
            <div className="border-s-2 border-accent ps-3">
              <dt className="text-caption font-medium text-muted-foreground">{t("darijaLabel")}</dt>
              <dd className="mt-1">
                <ArabicText className="block text-body text-foreground">{t("darija")}</ArabicText>
              </dd>
            </div>
            <div>
              <dt className="text-caption font-medium text-muted-foreground">{t("arabicLabel")}</dt>
              <dd className="mt-1">
                <ArabicText className="block text-body text-foreground">{t("arabic")}</ArabicText>
              </dd>
            </div>
          </dl>
        </article>

        <aside className="h-fit rounded-xl border border-s-4 border-border border-s-accent bg-surface p-5 sm:p-6">
          <p className="text-caption font-semibold text-muted-foreground uppercase">
            {t("calloutLabel")}
          </p>
          <h3 className="mt-2 text-h3 font-semibold text-foreground">{t("calloutTitle")}</h3>
          <p className="mt-2 text-body text-muted-foreground">{t("calloutBody")}</p>
        </aside>
      </div>
    </PreviewSection>
  );
}
