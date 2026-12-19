"use client";

import * as React from "react";
import { CircleAlert, LoaderCircle, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";

import { createStudentAction } from "@/app/actions/admin";
import { TempPasswordPanel } from "@/components/admin/temp-password-panel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";

type FieldErrors = {
  fullName?: "required" | "invalid";
  email?: "required" | "invalid" | "taken";
  username?: "invalid" | "taken";
  whatsapp?: "invalid";
};

const GENERAL_ERROR_KEYS = {
  unauthorized: "actions.errors.unauthorized",
  unexpected: "actions.errors.unexpected",
} as const;

function AdminCreateStudentDialog() {
  const t = useTranslations("Admin");
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [username, setUsername] = React.useState("");
  const [whatsapp, setWhatsapp] = React.useState("");
  const [preferredLanguage, setPreferredLanguage] = React.useState<"es" | "fr" | "ar">("es");
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [generalError, setGeneralError] = React.useState<string | null>(null);
  const [tempPassword, setTempPassword] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const resetState = () => {
    setFullName("");
    setEmail("");
    setUsername("");
    setWhatsapp("");
    setPreferredLanguage("es");
    setFieldErrors({});
    setGeneralError(null);
    setTempPassword(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (isPending) return;
    if (!nextOpen && tempPassword) {
      router.refresh();
    }
    if (!nextOpen) {
      resetState();
    }
    setOpen(nextOpen);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;

    setFieldErrors({});
    setGeneralError(null);

    startTransition(async () => {
      try {
        const result = await createStudentAction({
          fullName,
          email,
          username,
          whatsapp,
          preferredLanguage,
        });
        if (!result.ok) {
          if (result.error === "validation") {
            if (result.fieldErrors) {
              setFieldErrors(result.fieldErrors);
            } else {
              setGeneralError(t("actions.errors.unexpected"));
            }
          } else {
            setGeneralError(t(GENERAL_ERROR_KEYS[result.error]));
          }
          return;
        }

        setTempPassword(result.tempPassword);
        router.refresh();
      } catch (caught) {
        unstable_rethrow(caught);
        setGeneralError(t("actions.errors.unexpected"));
      }
    });
  };

  const errorText = (field: keyof FieldErrors) => {
    const value = fieldErrors[field];
    if (!value) return null;
    if (field === "whatsapp") return t("form.errors.whatsappInvalid");
    if (field === "username") {
      return t(value === "taken" ? "form.errors.usernameTaken" : "form.errors.usernameInvalid");
    }
    if (field === "email") {
      return t(
        value === "required"
          ? "form.errors.emailRequired"
          : value === "taken"
            ? "form.errors.emailTaken"
            : "form.errors.emailInvalid",
      );
    }
    return t(value === "required" ? "form.errors.fullNameRequired" : "form.errors.fullNameInvalid");
  };

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <UserPlus aria-hidden="true" />
        <span>{t("dashboard.createButton")}</span>
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("dashboard.createTitle")}</DialogTitle>
            <DialogDescription>{t("dashboard.createDescription")}</DialogDescription>
          </DialogHeader>

          {tempPassword ? (
            <TempPasswordPanel tempPassword={tempPassword} onDone={() => handleOpenChange(false)} />
          ) : (
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              {generalError ? (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-3.5 text-small text-destructive"
                >
                  <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p className="font-medium">{generalError}</p>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <Label htmlFor="create-full-name">{t("form.fullName")}</Label>
                <Input
                  id="create-full-name"
                  name="fullName"
                  type="text"
                  autoComplete="off"
                  aria-required="true"
                  aria-invalid={fieldErrors.fullName ? true : undefined}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder={t("form.fullNamePlaceholder")}
                  disabled={isPending}
                  maxLength={120}
                />
                {errorText("fullName") ? (
                  <p className="text-caption text-destructive">{errorText("fullName")}</p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="create-email">{t("form.email")}</Label>
                  <Input
                    id="create-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-required="true"
                    aria-invalid={fieldErrors.email ? true : undefined}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder={t("form.emailPlaceholder")}
                    disabled={isPending}
                    maxLength={320}
                    dir="ltr"
                  />
                  {errorText("email") ? (
                    <p className="text-caption text-destructive">{errorText("email")}</p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="create-username">
                    <span>{t("form.username")}</span>
                    <span className="font-normal text-muted-foreground">
                      ({t("form.optional")})
                    </span>
                  </Label>
                  <Input
                    id="create-username"
                    name="username"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={fieldErrors.username ? true : undefined}
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder={t("form.usernamePlaceholder")}
                    disabled={isPending}
                    maxLength={30}
                    dir="ltr"
                  />
                  {errorText("username") ? (
                    <p className="text-caption text-destructive">{errorText("username")}</p>
                  ) : (
                    <p className="text-caption text-muted-foreground">{t("form.usernameHint")}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="create-whatsapp">
                    <span>{t("form.whatsapp")}</span>
                    <span className="font-normal text-muted-foreground">
                      ({t("form.optional")})
                    </span>
                  </Label>
                  <Input
                    id="create-whatsapp"
                    name="whatsapp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    aria-invalid={fieldErrors.whatsapp ? true : undefined}
                    value={whatsapp}
                    onChange={(event) => setWhatsapp(event.target.value)}
                    placeholder={t("form.whatsappPlaceholder")}
                    disabled={isPending}
                    maxLength={20}
                    dir="ltr"
                  />
                  {errorText("whatsapp") ? (
                    <p className="text-caption text-destructive">{errorText("whatsapp")}</p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="create-language">{t("form.preferredLanguage")}</Label>
                  <select
                    id="create-language"
                    name="preferredLanguage"
                    value={preferredLanguage}
                    onChange={(event) =>
                      setPreferredLanguage(event.target.value as "es" | "fr" | "ar")
                    }
                    disabled={isPending}
                    className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground transition-colors focus-visible:outline-none"
                  >
                    <option value="es">{t("form.languages.es")}</option>
                    <option value="fr">{t("form.languages.fr")}</option>
                    <option value="ar">{t("form.languages.ar")}</option>
                  </select>
                </div>
              </div>

              <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                  disabled={isPending}
                >
                  {t("actions.cancel")}
                </Button>
                <Button type="submit" disabled={isPending} aria-busy={isPending}>
                  {isPending ? (
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
                  ) : (
                    <UserPlus aria-hidden="true" />
                  )}
                  <span>{isPending ? t("dashboard.creating") : t("dashboard.createSubmit")}</span>
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export { AdminCreateStudentDialog };
