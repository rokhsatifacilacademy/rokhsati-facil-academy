import { getTranslations } from "next-intl/server";

import { PreviewSection } from "@/components/preview/section";
import { SampleForm } from "@/components/preview/sample-form";

export async function FormsSection() {
  const t = await getTranslations("Preview.forms");

  return (
    <PreviewSection
      id="forms"
      eyebrow={t("eyebrow")}
      title={t("title")}
      description={t("description")}
    >
      <SampleForm />
    </PreviewSection>
  );
}
