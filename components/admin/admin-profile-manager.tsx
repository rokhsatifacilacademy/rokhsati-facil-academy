"use client";

import * as React from "react";
import { BadgeCheck, CircleAlert, Clock3, LoaderCircle, Mail, Save, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import { updateAdminProfileAction } from "@/app/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import type { PreferredLanguage } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { isValidUsername } from "@/lib/username";

type ProfileFieldKey = "fullName" | "username" | "preferredLanguage";

type AdminProfileManagerProps = {
  locale: string;
  admin: {
    fullName: string;
    email: string;
    username: string | null;
    preferredLanguage: PreferredLanguage;
    createdAt: string;
    lastLoginAt: string | null;
  };
};

const LANGUAGES: PreferredLanguage[] = ["es", "fr", "ar"];

function actionErrorKey(code: string) {
  if (code === "unauthorized") return "errors.unauthorized";
  if (code === "validation") return "errors.validation";
  return "errors.unexpected";
}

function AdminProfileManager({ locale, admin }: AdminProfileManagerProps) {
  const t = useTranslations("Admin");
  const router = useRouter();

  const [fullName, setFullName] = React.useState(admin.fullName);
  const [username, setUsername] = React.useState(admin.username ?? "");
  const [preferredLanguage, setPreferredLanguage] = React.useState<PreferredLanguage>(
    admin.preferredLanguage,
  );
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<ProfileFieldKey, string>>>(
    {},
  );

  const clearFieldError = (key: ProfileFieldKey) => {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const errors: Partial<Record<ProfileFieldKey, string>> = {};
    const trimmedName = fullName.trim();
    const trimmedUsername = username.trim();

    if (!trimmedName) {
      errors.fullName = t("profile.errors.fullNameRequired");
    } else if (trimmedName.length < 2 || trimmedName.length > 120) {
      errors.fullName = t("profile.errors.fullNameInvalid");
    }
    if (trimmedUsername && !isValidUsername(trimmedUsername)) {
      errors.username = t("profile.errors.usernameInvalid");
    }
    if (!LANGUAGES.includes(preferredLanguage)) {
      errors.preferredLanguage = t("profile.errors.preferredLanguageInvalid");
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError(t("profile.errors.validation"));
      return;
    }
    setFieldErrors({});

    setSaving(true);
    void (async () => {
      try {
        const result = await updateAdminProfileAction({
          fullName: trimmedName,
          username: trimmedUsername,
          preferredLanguage,
        });
        if (!result.ok) {
          if (result.fieldErrors) {
            const mapped: Partial<Record<ProfileFieldKey, string>> = {};
            if (result.fieldErrors.fullName === "required") {
              mapped.fullName = t("profile.errors.fullNameRequired");
            } else if (result.fieldErrors.fullName === "invalid") {
              mapped.fullName = t("profile.errors.fullNameInvalid");
            }
            if (result.fieldErrors.username === "invalid") {
              mapped.username = t("profile.errors.usernameInvalid");
            } else if (result.fieldErrors.username === "taken") {
              mapped.username = t("profile.errors.usernameTaken");
            }
            if (result.fieldErrors.preferredLanguage === "invalid") {
              mapped.preferredLanguage = t("profile.errors.preferredLanguageInvalid");
            }
            setFieldErrors(mapped);
          }
          setFormError(t(actionErrorKey(result.error) as never));
          return;
        }
        toast.success(t("profile.saved"));
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setFormError(t("profile.errors.unexpected"));
      } finally {
        setSaving(false);
      }
    })();
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)] xl:items-start">
      <Card className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
          >
            <UserRound className="size-5" />
          </span>
          <div>
            <h2 className="text-h3 font-semibold text-foreground">{t("profile.form.title")}</h2>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("profile.form.description")}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-5">
          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-3.5 text-small text-destructive"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p className="font-medium">{formError}</p>
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-full-name">{t("profile.fields.fullName")}</Label>
            <Input
              id="profile-full-name"
              value={fullName}
              onChange={(event) => {
                setFullName(event.target.value);
                clearFieldError("fullName");
              }}
              placeholder={t("profile.fields.fullNamePlaceholder")}
              maxLength={120}
              autoComplete="name"
              disabled={saving}
              aria-invalid={Boolean(fieldErrors.fullName)}
            />
            {fieldErrors.fullName ? (
              <p className="text-caption font-medium text-destructive">{fieldErrors.fullName}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-username">{t("profile.fields.username")}</Label>
            <Input
              id="profile-username"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                clearFieldError("username");
              }}
              placeholder={t("profile.fields.usernamePlaceholder")}
              maxLength={30}
              dir="ltr"
              className="font-latin"
              autoComplete="username"
              disabled={saving}
              aria-invalid={Boolean(fieldErrors.username)}
            />
            {fieldErrors.username ? (
              <p className="text-caption font-medium text-destructive">{fieldErrors.username}</p>
            ) : (
              <p className="text-caption text-muted-foreground">
                {t("profile.fields.usernameHint")}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-language">{t("profile.fields.preferredLanguage")}</Label>
            <select
              id="profile-language"
              value={preferredLanguage}
              onChange={(event) => {
                setPreferredLanguage(event.target.value as PreferredLanguage);
                clearFieldError("preferredLanguage");
              }}
              disabled={saving}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {t(`profile.languages.${lang}` as never)}
                </option>
              ))}
            </select>
            {fieldErrors.preferredLanguage ? (
              <p className="text-caption font-medium text-destructive">
                {fieldErrors.preferredLanguage}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-5">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setFullName(admin.fullName);
                setUsername(admin.username ?? "");
                setPreferredLanguage(admin.preferredLanguage);
                setFieldErrors({});
                setFormError(null);
              }}
            >
              {t("profile.reset")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-4" aria-hidden="true" />
              )}
              <span>{saving ? t("profile.saving") : t("profile.save")}</span>
            </Button>
          </div>
        </form>
      </Card>

      <div className="flex flex-col gap-6">
        <Card className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"
            >
              <BadgeCheck className="size-5" />
            </span>
            <div>
              <h2 className="text-h3 font-semibold text-foreground">
                {t("profile.account.title")}
              </h2>
              <p className="mt-1 text-caption text-muted-foreground">
                {t("profile.account.description")}
              </p>
            </div>
          </div>

          <dl className="mt-5 divide-y divide-border border-t border-border">
            <div className="flex flex-col gap-1 py-3">
              <dt className="text-caption font-medium text-muted-foreground">
                {t("profile.account.email")}
              </dt>
              <dd className="flex items-center gap-2 text-small font-semibold break-all text-foreground">
                <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span dir="ltr" className="font-latin">
                  {admin.email}
                </span>
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3">
              <dt className="text-caption font-medium text-muted-foreground">
                {t("profile.account.role")}
              </dt>
              <dd>
                <Badge variant="default">{t("shell.adminRole")}</Badge>
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3">
              <dt className="text-caption font-medium text-muted-foreground">
                {t("profile.account.createdAt")}
              </dt>
              <dd className="text-small text-foreground">{formatDate(admin.createdAt, locale)}</dd>
            </div>
            <div className="flex flex-col gap-1 py-3">
              <dt className="text-caption font-medium text-muted-foreground">
                {t("profile.account.lastLogin")}
              </dt>
              <dd className="flex items-center gap-2 text-small text-foreground">
                <Clock3 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>
                  {admin.lastLoginAt
                    ? formatDateTime(admin.lastLoginAt, locale)
                    : t("profile.account.never")}
                </span>
              </dd>
            </div>
          </dl>
          <p className="mt-4 rounded-lg border border-border bg-background p-3 text-caption text-muted-foreground">
            {t("profile.account.emailNote")}
          </p>
        </Card>
      </div>
    </div>
  );
}

export { AdminProfileManager };
