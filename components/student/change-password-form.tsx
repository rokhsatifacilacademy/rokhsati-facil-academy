"use client";

import * as React from "react";
import { CheckCircle2, CircleAlert, Eye, EyeOff, KeyRound, LoaderCircle } from "lucide-react";
import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { changePasswordAction, type ChangePasswordState } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";

const INITIAL_STATE: ChangePasswordState = {
  status: "idle",
  error: null,
};

type ChangePasswordFormProps = {
  locale: string;
  mustChange: boolean;
};

function PasswordField({
  id,
  name,
  label,
  placeholder,
  autoComplete,
  disabled,
}: {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  autoComplete: string;
  disabled: boolean;
}) {
  const t = useTranslations("Login");
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          maxLength={128}
          placeholder={placeholder}
          disabled={disabled}
          className="pe-12"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? t("hidePassword") : t("showPassword")}
          aria-pressed={visible}
          disabled={disabled}
          className="absolute end-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

function ChangePasswordForm({ locale, mustChange }: ChangePasswordFormProps) {
  const t = useTranslations("Student.account");
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(changePasswordAction, INITIAL_STATE);
  const formRef = React.useRef<HTMLFormElement>(null);

  React.useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
      if (mustChange) {
        router.refresh();
      }
    }
  }, [state.status, mustChange, router]);

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />

      {state.status === "error" && state.error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-3.5 text-small text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="font-medium">{t(`errors.${state.error}`)}</p>
        </div>
      ) : null}

      {state.status === "success" ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-success-border bg-success-soft p-3.5 text-small text-foreground"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
          <p className="font-medium">{t("passwordChanged")}</p>
        </div>
      ) : null}

      <PasswordField
        id="current-password"
        name="currentPassword"
        label={t("currentPassword")}
        placeholder={t("currentPasswordPlaceholder")}
        autoComplete="current-password"
        disabled={isPending}
      />
      <PasswordField
        id="new-password"
        name="newPassword"
        label={t("newPassword")}
        placeholder={t("newPasswordPlaceholder")}
        autoComplete="new-password"
        disabled={isPending}
      />
      <PasswordField
        id="confirm-password"
        name="confirmPassword"
        label={t("confirmPassword")}
        placeholder={t("confirmPasswordPlaceholder")}
        autoComplete="new-password"
        disabled={isPending}
      />

      <p className="text-caption text-muted-foreground">{t("passwordPolicy")}</p>

      <div>
        <Button type="submit" disabled={isPending} aria-busy={isPending}>
          {isPending ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <KeyRound aria-hidden="true" />
          )}
          <span>{isPending ? t("changingPassword") : t("changePassword")}</span>
        </Button>
      </div>
    </form>
  );
}

export { ChangePasswordForm };
