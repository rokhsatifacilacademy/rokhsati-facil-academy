"use client";

import * as React from "react";
import {
  CircleAlert,
  Globe2,
  Image as ImageIcon,
  LoaderCircle,
  Save,
  Settings2,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import { updateAcademySettingsAction } from "@/app/actions/admin-content";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import type { AcademySettings, SupportedLanguage } from "@/lib/data/site";
import { cn } from "@/lib/utils";

type AdminSettingsManagerProps = {
  settings: AcademySettings;
};

type FieldKey =
  | "academyName"
  | "logoUrl"
  | "contactEmail"
  | "contactPhone"
  | "whatsappNumber"
  | "defaultLanguage"
  | "availableLanguages"
  | "coursesVisibility";

const LANGUAGES: SupportedLanguage[] = ["ar", "es", "fr"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WHATSAPP_PATTERN = /^[1-9]\d{7,14}$/;

function actionErrorKey(code: string) {
  if (code === "unauthorized") return "errors.unauthorized";
  if (code === "validation") return "errors.validation";
  return "errors.unexpected";
}

function isValidLogoUrl(value: string) {
  if (!value) return true;
  if (value.startsWith("/")) {
    return !value.startsWith("//") && !value.includes("..");
  }
  return /^https:\/\/[^\s]+$/i.test(value);
}

function AdminSettingsManager({ settings }: AdminSettingsManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();

  const [academyName, setAcademyName] = React.useState(settings.academyName);
  const [logoUrl, setLogoUrl] = React.useState(settings.logoUrl);
  const [contactEmail, setContactEmail] = React.useState(settings.contactEmail);
  const [contactPhone, setContactPhone] = React.useState(settings.contactPhone);
  const [whatsappNumber, setWhatsappNumber] = React.useState(settings.whatsappNumber);
  const [defaultLanguage, setDefaultLanguage] = React.useState<SupportedLanguage>(
    settings.defaultLanguage,
  );
  const [availableLanguages, setAvailableLanguages] = React.useState<SupportedLanguage[]>(
    settings.availableLanguages,
  );
  const [maintenanceMode, setMaintenanceMode] = React.useState(settings.maintenanceMode);
  const [coursesVisibility, setCoursesVisibility] = React.useState<"published" | "hidden">(
    settings.coursesVisibility,
  );

  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<FieldKey, string>>>({});

  const reset = () => {
    setAcademyName(settings.academyName);
    setLogoUrl(settings.logoUrl);
    setContactEmail(settings.contactEmail);
    setContactPhone(settings.contactPhone);
    setWhatsappNumber(settings.whatsappNumber);
    setDefaultLanguage(settings.defaultLanguage);
    setAvailableLanguages(settings.availableLanguages);
    setMaintenanceMode(settings.maintenanceMode);
    setCoursesVisibility(settings.coursesVisibility);
    setFormError(null);
    setFieldErrors({});
  };

  const clearFieldError = (key: FieldKey) => {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const toggleLanguage = (lang: SupportedLanguage) => {
    setAvailableLanguages((prev) => {
      if (prev.includes(lang)) {
        if (prev.length <= 1 || lang === defaultLanguage) return prev;
        return prev.filter((value) => value !== lang);
      }
      return LANGUAGES.filter((value) => value === lang || prev.includes(value));
    });
    clearFieldError("availableLanguages");
  };

  const changeDefaultLanguage = (lang: SupportedLanguage) => {
    setDefaultLanguage(lang);
    setAvailableLanguages((prev) =>
      prev.includes(lang) ? prev : LANGUAGES.filter((value) => value === lang || prev.includes(value)),
    );
    clearFieldError("defaultLanguage");
    clearFieldError("availableLanguages");
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const errors: Partial<Record<FieldKey, string>> = {};
    const trimmedName = academyName.trim();
    const trimmedLogo = logoUrl.trim();
    const trimmedEmail = contactEmail.trim();
    const trimmedPhone = contactPhone.trim();
    const trimmedWhatsapp = whatsappNumber.trim();

    if (trimmedName.length < 2 || trimmedName.length > 160) {
      errors.academyName = t("settings.validation.academyName");
    }
    if (!isValidLogoUrl(trimmedLogo)) {
      errors.logoUrl = t("settings.validation.logoUrl");
    }
    if (trimmedEmail && !EMAIL_PATTERN.test(trimmedEmail)) {
      errors.contactEmail = t("settings.validation.email");
    }
    if (trimmedPhone.length > 40) {
      errors.contactPhone = t("settings.validation.phone");
    }
    if (trimmedWhatsapp && !WHATSAPP_PATTERN.test(trimmedWhatsapp.replace(/\D/g, ""))) {
      errors.whatsappNumber = t("settings.validation.whatsapp");
    }
    if (availableLanguages.length === 0) {
      errors.availableLanguages = t("settings.validation.languages");
    } else if (!availableLanguages.includes(defaultLanguage)) {
      errors.defaultLanguage = t("settings.validation.defaultLanguage");
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError(t("settings.errors.validation"));
      return;
    }
    setFieldErrors({});

    setSaving(true);
    void (async () => {
      try {
        const result = await updateAcademySettingsAction({
          academyName: trimmedName,
          logoUrl: trimmedLogo,
          contactEmail: trimmedEmail,
          contactPhone: trimmedPhone,
          whatsappNumber: trimmedWhatsapp,
          defaultLanguage,
          availableLanguages,
          maintenanceMode,
          coursesVisibility,
        });
        if (!result.ok) {
          setFormError(t(actionErrorKey(result.error) as never));
          return;
        }
        toast.success(t("settings.saved"));
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setFormError(t("settings.errors.unexpected"));
      } finally {
        setSaving(false);
      }
    })();
  };

  const logoPreview = isValidLogoUrl(logoUrl.trim()) ? logoUrl.trim() : "";
  const saveButton = (
    <Button type="submit" disabled={saving}>
      {saving ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <Save className="size-4" aria-hidden="true" />
      )}
      <span>{saving ? t("settings.saving") : t("settings.save")}</span>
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
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <Settings2 className="size-5" />
            </span>
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("settings.sections.identityTitle")}
              </h2>
              <p className="mt-1 text-caption text-muted-foreground">
                {t("settings.sections.identityDescription")}
              </p>
            </div>
          </div>
          {saveButton}
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-academy-name">{t("settings.fields.academyName")}</Label>
            <Input
              id="settings-academy-name"
              value={academyName}
              onChange={(event) => {
                setAcademyName(event.target.value);
                clearFieldError("academyName");
              }}
              placeholder={t("settings.fields.academyNamePlaceholder")}
              maxLength={160}
              disabled={saving}
              aria-invalid={Boolean(fieldErrors.academyName)}
            />
            {fieldErrors.academyName ? (
              <p className="text-caption font-medium text-destructive">{fieldErrors.academyName}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-logo-url">{t("settings.fields.logoUrl")}</Label>
            <div className="flex items-center gap-3">
              {logoPreview ? (
                <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-background">
                  <Image
                    src={logoPreview}
                    alt=""
                    width={44}
                    height={44}
                    unoptimized
                    className="size-11 object-contain"
                  />
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-border bg-background text-muted-foreground"
                >
                  <ImageIcon className="size-4" />
                </span>
              )}
              <Input
                id="settings-logo-url"
                value={logoUrl}
                onChange={(event) => {
                  setLogoUrl(event.target.value);
                  clearFieldError("logoUrl");
                }}
                placeholder={t("settings.fields.logoUrlPlaceholder")}
                maxLength={500}
                dir="ltr"
                className="font-latin"
                disabled={saving}
                aria-invalid={Boolean(fieldErrors.logoUrl)}
              />
            </div>
            {fieldErrors.logoUrl ? (
              <p className="text-caption font-medium text-destructive">{fieldErrors.logoUrl}</p>
            ) : (
              <p className="text-caption text-muted-foreground">{t("settings.fields.logoUrlHint")}</p>
            )}
          </div>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
          >
            <Globe2 className="size-5" />
          </span>
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("settings.sections.contactTitle")}
            </h2>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("settings.sections.contactDescription")}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-contact-email">{t("settings.fields.contactEmail")}</Label>
            <Input
              id="settings-contact-email"
              type="email"
              value={contactEmail}
              onChange={(event) => {
                setContactEmail(event.target.value);
                clearFieldError("contactEmail");
              }}
              placeholder={t("settings.fields.contactEmailPlaceholder")}
              maxLength={320}
              dir="ltr"
              className="font-latin"
              disabled={saving}
              aria-invalid={Boolean(fieldErrors.contactEmail)}
            />
            {fieldErrors.contactEmail ? (
              <p className="text-caption font-medium text-destructive">
                {fieldErrors.contactEmail}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-whatsapp">{t("settings.fields.whatsappNumber")}</Label>
            <Input
              id="settings-whatsapp"
              type="tel"
              value={whatsappNumber}
              onChange={(event) => {
                setWhatsappNumber(event.target.value);
                clearFieldError("whatsappNumber");
              }}
              placeholder={t("settings.fields.whatsappNumberPlaceholder")}
              maxLength={40}
              dir="ltr"
              className="font-latin"
              disabled={saving}
              aria-invalid={Boolean(fieldErrors.whatsappNumber)}
            />
            {fieldErrors.whatsappNumber ? (
              <p className="text-caption font-medium text-destructive">
                {fieldErrors.whatsappNumber}
              </p>
            ) : (
              <p className="text-caption text-muted-foreground">
                {t("settings.fields.whatsappNumberHint")}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-contact-phone">{t("settings.fields.contactPhone")}</Label>
            <Input
              id="settings-contact-phone"
              type="tel"
              value={contactPhone}
              onChange={(event) => {
                setContactPhone(event.target.value);
                clearFieldError("contactPhone");
              }}
              placeholder={t("settings.fields.contactPhonePlaceholder")}
              maxLength={40}
              dir="ltr"
              className="font-latin"
              disabled={saving}
              aria-invalid={Boolean(fieldErrors.contactPhone)}
            />
            {fieldErrors.contactPhone ? (
              <p className="text-caption font-medium text-destructive">
                {fieldErrors.contactPhone}
              </p>
            ) : null}
          </div>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
          >
            <Globe2 className="size-5" />
          </span>
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("settings.sections.languagesTitle")}
            </h2>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("settings.sections.languagesDescription")}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="settings-default-language">
              {t("settings.fields.defaultLanguage")}
            </Label>
            <select
              id="settings-default-language"
              value={defaultLanguage}
              onChange={(event) =>
                changeDefaultLanguage(event.target.value as SupportedLanguage)
              }
              disabled={saving}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {t(`settings.languages.${lang}` as never)}
                </option>
              ))}
            </select>
            {fieldErrors.defaultLanguage ? (
              <p className="text-caption font-medium text-destructive">
                {fieldErrors.defaultLanguage}
              </p>
            ) : (
              <p className="text-caption text-muted-foreground">
                {t("settings.fields.defaultLanguageHint")}
              </p>
            )}
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-small font-medium text-foreground">
              {t("settings.fields.availableLanguages")}
            </legend>
            <div className="flex flex-col gap-2">
              {LANGUAGES.map((lang) => {
                const checked = availableLanguages.includes(lang);
                const isDefault = defaultLanguage === lang;
                return (
                  <label
                    key={lang}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-small",
                      checked ? "border-primary bg-secondary/50" : "border-border bg-background",
                      saving && "cursor-not-allowed opacity-60",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleLanguage(lang)}
                      disabled={saving || isDefault}
                      className="size-4 accent-primary"
                    />
                    <span className="font-medium text-foreground">
                      {t(`settings.languages.${lang}` as never)}
                    </span>
                    {isDefault ? (
                      <span className="ms-auto text-caption text-muted-foreground">
                        {t("settings.fields.defaultBadge")}
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
            {fieldErrors.availableLanguages ? (
              <p className="text-caption font-medium text-destructive">
                {fieldErrors.availableLanguages}
              </p>
            ) : (
              <p className="text-caption text-muted-foreground">
                {t("settings.fields.availableLanguagesHint")}
              </p>
            )}
          </fieldset>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
          >
            <ShieldAlert className="size-5" />
          </span>
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("settings.sections.platformTitle")}
            </h2>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("settings.sections.platformDescription")}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-5">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-small font-medium text-foreground">
              {t("settings.fields.coursesVisibility")}
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["published", "hidden"] as const).map((value) => {
                const selected = coursesVisibility === value;
                return (
                  <label
                    key={value}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-lg border p-3",
                      selected ? "border-primary bg-secondary/50" : "border-border bg-background",
                      saving && "cursor-not-allowed opacity-60",
                    )}
                  >
                    <input
                      type="radio"
                      name="courses-visibility"
                      value={value}
                      checked={selected}
                      onChange={() => setCoursesVisibility(value)}
                      disabled={saving}
                      className="mt-0.5 size-4 accent-primary"
                    />
                    <span>
                      <span className="block text-small font-semibold text-foreground">
                        {t(`settings.coursesVisibility.${value}` as never)}
                      </span>
                      <span className="mt-0.5 block text-caption text-muted-foreground">
                        {t(`settings.coursesVisibility.${value}Hint` as never)}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <label
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border p-3",
              maintenanceMode ? "border-warning/50 bg-warning-soft" : "border-border bg-background",
              saving && "cursor-not-allowed opacity-60",
            )}
          >
            <input
              type="checkbox"
              checked={maintenanceMode}
              onChange={(event) => setMaintenanceMode(event.target.checked)}
              disabled={saving}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>
              <span className="block text-small font-semibold text-foreground">
                {t("settings.fields.maintenanceMode")}
              </span>
              <span className="mt-0.5 block text-caption text-muted-foreground">
                {t("settings.fields.maintenanceModeHint")}
              </span>
            </span>
          </label>
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
          >
            <UserRound className="size-5" />
          </span>
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("settings.profileNote.title")}
            </h2>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("settings.profileNote.description")}
            </p>
          </div>
        </div>
        <Link
          href="/admin/profile"
          className={cn(buttonVariants({ variant: "outline" }), "shrink-0 self-start sm:self-auto")}
        >
          {t("settings.profileNote.link")}
        </Link>
      </Card>

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={reset} disabled={saving}>
          {t("settings.reset")}
        </Button>
        {saveButton}
      </div>
    </form>
  );
}

export { AdminSettingsManager };
