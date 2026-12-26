"use client";

import * as React from "react";
import {
  ArrowLeft,
  CircleAlert,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  LogIn,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";

import { loginAction, type LoginErrorCode } from "@/app/actions/auth";
import { ForgotPasswordDialog } from "@/components/auth/forgot-password-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type LoginFormProps = {
  locale: string;
  nextPath: string | null;
  supportUrl: string | null;
  whatsAppNumber: string | null;
  passwordRecoveryUrl: string | null;
};

const ERROR_KEYS = {
  required: "errors.required",
  invalidCredentials: "errors.invalidCredentials",
  emailNotConfirmed: "errors.emailNotConfirmed",
  inactive: "errors.inactive",
  suspended: "errors.suspended",
  rateLimited: "errors.rateLimited",
  network: "errors.network",
  unexpected: "errors.network",
} as const satisfies Record<LoginErrorCode, string>;

function LoginForm({
  locale,
  nextPath,
  supportUrl,
  whatsAppNumber,
  passwordRecoveryUrl,
}: LoginFormProps) {
  const t = useTranslations("Login");
  const [identifier, setIdentifier] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [remember, setRemember] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState<LoginErrorCode | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const errorMessage = error ? t(ERROR_KEYS[error]) : null;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isPending) {
      return;
    }

    if (!identifier.trim() || !password) {
      setError("required");
      return;
    }

    setError(null);

    const formData = new FormData();
    formData.set("locale", locale);
    formData.set("identifier", identifier);
    formData.set("password", password);
    if (nextPath) {
      formData.set("next", nextPath);
    }
    if (remember) {
      formData.set("remember", "1");
    }

    startTransition(async () => {
      try {
        const result = await loginAction({ error: null, identifier }, formData);
        if (result?.error) {
          setError(result.error);
        }
      } catch (caught) {
        unstable_rethrow(caught);
        setError("network");
      }
    });
  };

  return (
    <section
      aria-labelledby="login-title"
      className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8"
    >
      <div className="flex size-12 items-center justify-center rounded-xl bg-secondary text-primary">
        <LogIn className="flip-in-rtl size-5" aria-hidden="true" />
      </div>
      <p className="mt-5 text-overline font-semibold text-primary uppercase">{t("eyebrow")}</p>
      <h1 id="login-title" className="mt-2 text-h2 font-semibold text-foreground">
        {t("title")}
      </h1>
      <p className="mt-3 text-body text-muted-foreground">{t("description")}</p>

      <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-5">
        {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-3.5 text-small text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="font-medium">{errorMessage}</p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="login-identifier">{t("identifierLabel")}</Label>
          <div className="relative">
            <UserRound
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="login-identifier"
              name="identifier"
              type="text"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={320}
              placeholder={t("identifierPlaceholder")}
              value={identifier}
              onChange={(event) => {
                setIdentifier(event.target.value);
                if (error) setError(null);
              }}
              disabled={isPending}
              aria-invalid={
                error === "required" || error === "invalidCredentials" ? true : undefined
              }
              className="ps-10"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="login-password">{t("passwordLabel")}</Label>
          <div className="relative">
            <LockKeyhole
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              maxLength={128}
              placeholder={t("passwordPlaceholder")}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (error) setError(null);
              }}
              disabled={isPending}
              aria-invalid={
                error === "required" || error === "invalidCredentials" ? true : undefined
              }
              className="ps-10 pe-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? t("hidePassword") : t("showPassword")}
              aria-pressed={showPassword}
              className="absolute end-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <label htmlFor="login-remember" className="flex cursor-pointer items-center gap-2.5">
            <input
              id="login-remember"
              name="remember"
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              disabled={isPending}
              className="size-4 accent-primary"
            />
            <span className="text-small font-medium text-foreground">{t("remember")}</span>
          </label>
          <ForgotPasswordDialog whatsAppNumber={whatsAppNumber} whatsAppUrl={passwordRecoveryUrl} />
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          aria-busy={isPending}
          className="w-full text-white"
        >
          {isPending ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <LogIn className="flip-in-rtl" aria-hidden="true" />
          )}
          <span>{isPending ? t("submitting") : t("submit")}</span>
        </Button>
      </form>

      <div className="mt-6 rounded-lg border border-border bg-background p-4 text-small text-muted-foreground">
        {supportUrl ? (
          <a
            href={supportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("support")}
          </a>
        ) : (
          <p>{t("support")}</p>
        )}
        <p className="mt-2 text-caption">{t("noAccountNote")}</p>
      </div>

      <div className="mt-5 flex justify-center">
        <Link
          href="/"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "text-muted-foreground hover:text-foreground",
          )}
        >
          <ArrowLeft className="flip-in-rtl" aria-hidden="true" />
          <span>{t("backHome")}</span>
        </Link>
      </div>
    </section>
  );
}

export { LoginForm };
