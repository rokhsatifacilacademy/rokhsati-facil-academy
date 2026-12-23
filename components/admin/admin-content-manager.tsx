"use client";

import * as React from "react";
import { CircleAlert, LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import { updateSiteContentAction } from "@/app/actions/admin-content";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import type { LocalizedText, SiteContent } from "@/lib/data/site";

type ContentDraft = Omit<SiteContent, "updatedAt">;
type TextSectionKey = "hero" | "intro" | "about" | "contact" | "footer" | "seo";
type TextFieldKey = "badge" | "title" | "subtitle" | "body" | "note" | "description";
type LanguageKey = keyof LocalizedText;

const LANGUAGES: LanguageKey[] = ["ar", "es", "fr"];
const MAX_FAQ = 40;
const MAX_TESTIMONIALS = 30;

function emptyLocalized(): LocalizedText {
  return { ar: "", es: "", fr: "" };
}

function newId(prefix: string) {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`.slice(0, 60);
}

function hasAnyText(value: LocalizedText) {
  return Boolean(value.ar.trim() || value.es.trim() || value.fr.trim());
}

function actionErrorKey(code: string) {
  if (code === "unauthorized") return "errors.unauthorized";
  if (code === "validation") return "errors.validation";
  return "errors.unexpected";
}

type LocalizedFieldProps = {
  label: string;
  value: LocalizedText;
  onChange: (lang: LanguageKey, value: string) => void;
  maxLength: number;
  multiline?: boolean;
  rows?: number;
  disabled?: boolean;
};

function LocalizedField({
  label,
  value,
  onChange,
  maxLength,
  multiline = false,
  rows = 3,
  disabled = false,
}: LocalizedFieldProps) {
  const t = useTranslations("Admin");

  return (
    <div className="flex flex-col gap-2">
      <Label>{label}</Label>
      <div className="grid gap-3 lg:grid-cols-3">
        {LANGUAGES.map((lang) => {
          const languageLabel = t(`content.languages.${lang}` as never);
          return (
            <div key={lang} className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-muted-foreground">
                {languageLabel}
              </span>
              {multiline ? (
                <Textarea
                  value={value[lang]}
                  onChange={(event) => onChange(lang, event.target.value)}
                  maxLength={maxLength}
                  rows={rows}
                  disabled={disabled}
                  dir={lang === "ar" ? "rtl" : "ltr"}
                  lang={lang}
                  aria-label={`${label} · ${languageLabel}`}
                />
              ) : (
                <Input
                  value={value[lang]}
                  onChange={(event) => onChange(lang, event.target.value)}
                  maxLength={maxLength}
                  disabled={disabled}
                  dir={lang === "ar" ? "rtl" : "ltr"}
                  lang={lang}
                  aria-label={`${label} · ${languageLabel}`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type AdminContentManagerProps = {
  content: SiteContent;
};

function AdminContentManager({ content }: AdminContentManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();

  const [draft, setDraft] = React.useState<ContentDraft>(() => {
    const { updatedAt: _updatedAt, ...rest } = content;
    void _updatedAt;
    return {
      ...rest,
      faq: rest.faq.map((item) => ({ ...item })),
      testimonials: rest.testimonials.map((item) => ({ ...item })),
    };
  });
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [invalidFaqIds, setInvalidFaqIds] = React.useState<string[]>([]);
  const [invalidTestimonialIds, setInvalidTestimonialIds] = React.useState<string[]>([]);

  const setSectionField = (
    section: TextSectionKey,
    field: TextFieldKey,
    lang: LanguageKey,
    value: string,
  ) => {
    setDraft((prev) => {
      const sectionRecord = prev[section] as unknown as Record<string, LocalizedText>;
      const existing = sectionRecord[field] ?? emptyLocalized();
      return {
        ...prev,
        [section]: {
          ...sectionRecord,
          [field]: { ...existing, [lang]: value },
        },
      } as ContentDraft;
    });
  };

  const sectionField = (section: TextSectionKey, field: TextFieldKey): LocalizedText => {
    const sectionRecord = draft[section] as unknown as Record<string, LocalizedText>;
    return sectionRecord[field] ?? emptyLocalized();
  };

  const updateFaq = (index: number, patch: Partial<SiteContent["faq"][number]>) => {
    setDraft((prev) => ({
      ...prev,
      faq: prev.faq.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    }));
  };

  const setFaqLocalized = (
    index: number,
    field: "question" | "answer",
    lang: LanguageKey,
    value: string,
  ) => {
    const current = draft.faq[index];
    if (!current) return;
    updateFaq(
      index,
      field === "question"
        ? { question: { ...current.question, [lang]: value } }
        : { answer: { ...current.answer, [lang]: value } },
    );
  };

  const addFaq = () => {
    setDraft((prev) =>
      prev.faq.length >= MAX_FAQ
        ? prev
        : {
            ...prev,
            faq: [
              ...prev.faq,
              { id: newId("faq"), question: emptyLocalized(), answer: emptyLocalized() },
            ],
          },
    );
  };

  const removeFaq = (index: number) => {
    setDraft((prev) => ({ ...prev, faq: prev.faq.filter((_, i) => i !== index) }));
  };

  const updateTestimonial = (
    index: number,
    patch: Partial<SiteContent["testimonials"][number]>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      testimonials: prev.testimonials.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    }));
  };

  const setTestimonialLocalized = (
    index: number,
    field: "role" | "quote",
    lang: LanguageKey,
    value: string,
  ) => {
    const current = draft.testimonials[index];
    if (!current) return;
    updateTestimonial(
      index,
      field === "role"
        ? { role: { ...current.role, [lang]: value } }
        : { quote: { ...current.quote, [lang]: value } },
    );
  };

  const addTestimonial = () => {
    setDraft((prev) =>
      prev.testimonials.length >= MAX_TESTIMONIALS
        ? prev
        : {
            ...prev,
            testimonials: [
              ...prev.testimonials,
              {
                id: newId("testimonial"),
                name: "",
                role: emptyLocalized(),
                quote: emptyLocalized(),
              },
            ],
          },
    );
  };

  const removeTestimonial = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      testimonials: prev.testimonials.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const faqIds = new Set<string>();
    const badFaq: string[] = [];
    for (const item of draft.faq) {
      if (faqIds.has(item.id) || !hasAnyText(item.question)) badFaq.push(item.id);
      faqIds.add(item.id);
    }
    const testimonialIds = new Set<string>();
    const badTestimonials: string[] = [];
    for (const item of draft.testimonials) {
      if (testimonialIds.has(item.id) || !item.name.trim() || !hasAnyText(item.quote)) {
        badTestimonials.push(item.id);
      }
      testimonialIds.add(item.id);
    }

    setInvalidFaqIds(badFaq);
    setInvalidTestimonialIds(badTestimonials);
    if (badFaq.length > 0 || badTestimonials.length > 0) {
      setFormError(t("content.errors.validation"));
      return;
    }

    setSaving(true);
    void (async () => {
      try {
        const result = await updateSiteContentAction(draft);
        if (!result.ok) {
          setFormError(t(actionErrorKey(result.error) as never));
          return;
        }
        toast.success(t("content.saved"));
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setFormError(t("content.errors.unexpected"));
      } finally {
        setSaving(false);
      }
    })();
  };

  const saveButton = (
    <Button type="submit" disabled={saving}>
      {saving ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <Save aria-hidden="true" />
      )}
      <span>{saving ? t("content.saving") : t("content.save")}</span>
    </Button>
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-3.5 text-small text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="font-medium">{formError}</p>
        </div>
      ) : null}

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("content.sections.heroTitle")}
            </h2>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("content.sections.heroDescription")}
            </p>
          </div>
          {saveButton}
        </div>
        <div className="mt-5 flex flex-col gap-5">
          <LocalizedField
            label={t("content.fields.heroBadge")}
            value={sectionField("hero", "badge")}
            onChange={(lang, value) => setSectionField("hero", "badge", lang, value)}
            maxLength={160}
            disabled={saving}
          />
          <LocalizedField
            label={t("content.fields.heroTitle")}
            value={sectionField("hero", "title")}
            onChange={(lang, value) => setSectionField("hero", "title", lang, value)}
            maxLength={240}
            disabled={saving}
          />
          <LocalizedField
            label={t("content.fields.heroSubtitle")}
            value={sectionField("hero", "subtitle")}
            onChange={(lang, value) => setSectionField("hero", "subtitle", lang, value)}
            maxLength={1200}
            multiline
            rows={3}
            disabled={saving}
          />
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div>
          <h2 className="text-h3 font-semibold text-foreground">
            {t("content.sections.introTitle")}
          </h2>
          <p className="mt-1 text-caption text-muted-foreground">
            {t("content.sections.introDescription")}
          </p>
        </div>
        <div className="mt-5 flex flex-col gap-5">
          <LocalizedField
            label={t("content.fields.introTitle")}
            value={sectionField("intro", "title")}
            onChange={(lang, value) => setSectionField("intro", "title", lang, value)}
            maxLength={200}
            disabled={saving}
          />
          <LocalizedField
            label={t("content.fields.introBody")}
            value={sectionField("intro", "body")}
            onChange={(lang, value) => setSectionField("intro", "body", lang, value)}
            maxLength={3000}
            multiline
            rows={4}
            disabled={saving}
          />
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div>
          <h2 className="text-h3 font-semibold text-foreground">
            {t("content.sections.aboutTitle")}
          </h2>
          <p className="mt-1 text-caption text-muted-foreground">
            {t("content.sections.aboutDescription")}
          </p>
        </div>
        <div className="mt-5 flex flex-col gap-5">
          <LocalizedField
            label={t("content.fields.aboutTitle")}
            value={sectionField("about", "title")}
            onChange={(lang, value) => setSectionField("about", "title", lang, value)}
            maxLength={200}
            disabled={saving}
          />
          <LocalizedField
            label={t("content.fields.aboutBody")}
            value={sectionField("about", "body")}
            onChange={(lang, value) => setSectionField("about", "body", lang, value)}
            maxLength={4000}
            multiline
            rows={5}
            disabled={saving}
          />
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div>
          <h2 className="text-h3 font-semibold text-foreground">
            {t("content.sections.contactTitle")}
          </h2>
          <p className="mt-1 text-caption text-muted-foreground">
            {t("content.sections.contactDescription")}
          </p>
        </div>
        <div className="mt-5 flex flex-col gap-5">
          <LocalizedField
            label={t("content.fields.contactTitle")}
            value={sectionField("contact", "title")}
            onChange={(lang, value) => setSectionField("contact", "title", lang, value)}
            maxLength={200}
            disabled={saving}
          />
          <LocalizedField
            label={t("content.fields.contactBody")}
            value={sectionField("contact", "body")}
            onChange={(lang, value) => setSectionField("contact", "body", lang, value)}
            maxLength={2000}
            multiline
            rows={3}
            disabled={saving}
          />
          <LocalizedField
            label={t("content.fields.footerNote")}
            value={sectionField("footer", "note")}
            onChange={(lang, value) => setSectionField("footer", "note", lang, value)}
            maxLength={600}
            multiline
            rows={2}
            disabled={saving}
          />
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div>
          <h2 className="text-h3 font-semibold text-foreground">
            {t("content.sections.seoTitle")}
          </h2>
          <p className="mt-1 text-caption text-muted-foreground">
            {t("content.sections.seoDescription")}
          </p>
        </div>
        <div className="mt-5 flex flex-col gap-5">
          <LocalizedField
            label={t("content.fields.seoTitle")}
            value={sectionField("seo", "title")}
            onChange={(lang, value) => setSectionField("seo", "title", lang, value)}
            maxLength={200}
            disabled={saving}
          />
          <LocalizedField
            label={t("content.fields.seoDescription")}
            value={sectionField("seo", "description")}
            onChange={(lang, value) => setSectionField("seo", "description", lang, value)}
            maxLength={500}
            multiline
            rows={2}
            disabled={saving}
          />
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("content.sections.faqTitle")}
            </h2>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("content.sections.faqDescription")}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={addFaq}
            disabled={saving || draft.faq.length >= MAX_FAQ}
          >
            <Plus aria-hidden="true" />
            <span>{t("content.faq.add")}</span>
          </Button>
        </div>
        {draft.faq.length === 0 ? (
          <p className="mt-5 rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
            {t("content.faq.empty")}
          </p>
        ) : (
          <ul className="mt-5 flex flex-col gap-4">
            {draft.faq.map((item, index) => {
              const invalid = invalidFaqIds.includes(item.id);
              return (
                <li key={item.id}>
                  <div className="rounded-lg border border-border bg-background p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-small font-semibold text-foreground">
                        {t("content.faq.itemTitle", { index: index + 1 })}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                        onClick={() => removeFaq(index)}
                        disabled={saving}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        <span>{t("content.faq.remove")}</span>
                      </Button>
                    </div>
                    <div className="mt-4 flex flex-col gap-4">
                      <LocalizedField
                        label={t("content.faq.questionLabel")}
                        value={item.question}
                        onChange={(lang, value) => {
                          setFaqLocalized(index, "question", lang, value);
                          if (invalidFaqIds.includes(item.id)) {
                            setInvalidFaqIds((current) =>
                              current.filter((id) => id !== item.id),
                            );
                          }
                        }}
                        maxLength={300}
                        disabled={saving}
                      />
                      <LocalizedField
                        label={t("content.faq.answerLabel")}
                        value={item.answer}
                        onChange={(lang, value) =>
                          setFaqLocalized(index, "answer", lang, value)
                        }
                        maxLength={2000}
                        multiline
                        rows={2}
                        disabled={saving}
                      />
                    </div>
                    {invalid ? (
                      <p
                        role="alert"
                        className="mt-3 flex items-start gap-2 text-caption font-medium text-destructive"
                      >
                        <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        <span>{t("content.faq.questionRequired")}</span>
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("content.sections.testimonialsTitle")}
            </h2>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("content.sections.testimonialsDescription")}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={addTestimonial}
            disabled={saving || draft.testimonials.length >= MAX_TESTIMONIALS}
          >
            <Plus aria-hidden="true" />
            <span>{t("content.testimonials.add")}</span>
          </Button>
        </div>
        {draft.testimonials.length === 0 ? (
          <p className="mt-5 rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
            {t("content.testimonials.empty")}
          </p>
        ) : (
          <ul className="mt-5 flex flex-col gap-4">
            {draft.testimonials.map((item, index) => {
              const invalid = invalidTestimonialIds.includes(item.id);
              return (
                <li key={item.id}>
                  <div className="rounded-lg border border-border bg-background p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-small font-semibold text-foreground">
                        {t("content.testimonials.itemTitle", { index: index + 1 })}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                        onClick={() => removeTestimonial(index)}
                        disabled={saving}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        <span>{t("content.testimonials.remove")}</span>
                      </Button>
                    </div>
                    <div className="mt-4 flex flex-col gap-4">
                      <div className="flex flex-col gap-2">
                        <Label
                          htmlFor={`testimonial-name-${item.id}`}
                        >
                          {t("content.testimonials.nameLabel")}
                        </Label>
                        <Input
                          id={`testimonial-name-${item.id}`}
                          value={item.name}
                          onChange={(event) => {
                            updateTestimonial(index, { name: event.target.value });
                            if (invalidTestimonialIds.includes(item.id)) {
                              setInvalidTestimonialIds((current) =>
                                current.filter((id) => id !== item.id),
                              );
                            }
                          }}
                          maxLength={120}
                          disabled={saving}
                          className="max-w-md"
                        />
                      </div>
                      <LocalizedField
                        label={t("content.testimonials.roleLabel")}
                        value={item.role}
                        onChange={(lang, value) =>
                          setTestimonialLocalized(index, "role", lang, value)
                        }
                        maxLength={160}
                        disabled={saving}
                      />
                      <LocalizedField
                        label={t("content.testimonials.quoteLabel")}
                        value={item.quote}
                        onChange={(lang, value) => {
                          setTestimonialLocalized(index, "quote", lang, value);
                          if (invalidTestimonialIds.includes(item.id)) {
                            setInvalidTestimonialIds((current) =>
                              current.filter((id) => id !== item.id),
                            );
                          }
                        }}
                        maxLength={1200}
                        multiline
                        rows={2}
                        disabled={saving}
                      />
                    </div>
                    {invalid ? (
                      <p
                        role="alert"
                        className="mt-3 flex items-start gap-2 text-caption font-medium text-destructive"
                      >
                        <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        <span>{t("content.testimonials.required")}</span>
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={() => {
            const { updatedAt: _updatedAt, ...rest } = content;
            void _updatedAt;
            setDraft({
              ...rest,
              faq: rest.faq.map((item) => ({ ...item })),
              testimonials: rest.testimonials.map((item) => ({ ...item })),
            });
            setFormError(null);
            setInvalidFaqIds([]);
            setInvalidTestimonialIds([]);
          }}
        >
          {t("content.discard")}
        </Button>
        {saveButton}
      </div>
    </form>
  );
}

export { AdminContentManager };
