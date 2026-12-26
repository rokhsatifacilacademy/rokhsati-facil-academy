import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { safeNextPath } from "@/lib/auth/redirects";
import { getCurrentUser } from "@/lib/auth/session";
import { buildAcademyWhatsAppUrl, getAcademyWhatsAppConfig } from "@/lib/config";
import { resolveLocale } from "@/lib/locale";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Login.meta");

  return {
    title: t("title"),
    description: t("description"),
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = resolveLocale(rawLocale);
  const { next } = await searchParams;
  const nextPath = safeNextPath(next, locale);
  const user = await getCurrentUser();

  if (user) {
    if (user.role === "ADMIN") {
      redirect(nextPath?.startsWith(`/${locale}/admin`) ? nextPath : `/${locale}/admin`);
    }

    if (user.mustChangePassword) {
      redirect(`/${locale}/student/account?password=required`);
    }

    redirect(nextPath ?? `/${locale}/dashboard`);
  }

  const whatsApp = getAcademyWhatsAppConfig(locale);
  const supportUrl = buildAcademyWhatsAppUrl(locale);

  return (
    <LoginForm
      locale={locale}
      nextPath={nextPath}
      supportUrl={supportUrl}
      whatsAppNumber={whatsApp.displayNumber}
      passwordRecoveryUrl={whatsApp.passwordRecoveryUrl}
    />
  );
}
