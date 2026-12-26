/**
 * Central academy configuration.
 *
 * ACADEMY_WHATSAPP_NUMBER is the single source for every WhatsApp link. It
 * must contain the international number with country code and digits only
 * (for example 2126XXXXXXXX). When it is missing or invalid, no fake number is
 * generated: callers display a safe "not configured" message instead.
 */
import type { Locale } from "@/i18n/routing";

const WHATSAPP_ENROLLMENT_MESSAGE_AR =
  "السلام عليكم، بغيت ننخرط فالمنصة ونسجل باش نبدا التحضير لامتحان رخصة السياقة.";

const WHATSAPP_ENROLLMENT_MESSAGE_ES =
  "Hola, quiero inscribirme en la plataforma y empezar a prepararme para el examen de conducir.";

const WHATSAPP_ENROLLMENT_MESSAGE_FR =
  "Bonjour, je souhaite m'inscrire sur la plateforme et commencer à me préparer à l'examen du permis de conduire.";

/** Exact prefilled Spanish message required for the password-recovery flow. */
export const WHATSAPP_PASSWORD_RECOVERY_MESSAGE =
  "Hola, he olvidado mi contraseña y necesito ayuda para recuperar el acceso a mi cuenta de Rokhsati Fácil Academy.";

const WHATSAPP_PASSWORD_RECOVERY_MESSAGE_AR =
  "مرحباً، نسيت كلمة مروري وأحتاج مساعدة لاستعادة الوصول إلى حسابي في أكاديمية روخساتى فácil.";

const WHATSAPP_PASSWORD_RECOVERY_MESSAGE_FR =
  "Bonjour, j'ai oublié mon mot de passe et j'ai besoin d'aide pour récupérer l'accès à mon compte Rokhsati Fácil Academy.";

function getWhatsAppEnrollmentMessage(locale: Locale | undefined): string {
  if (locale === "fr") return WHATSAPP_ENROLLMENT_MESSAGE_FR;
  if (locale === "ar") return WHATSAPP_ENROLLMENT_MESSAGE_AR;
  return WHATSAPP_ENROLLMENT_MESSAGE_ES;
}

function getWhatsAppPasswordRecoveryMessage(locale: Locale | undefined): string {
  if (locale === "ar") return WHATSAPP_PASSWORD_RECOVERY_MESSAGE_AR;
  if (locale === "fr") return WHATSAPP_PASSWORD_RECOVERY_MESSAGE_FR;
  return WHATSAPP_PASSWORD_RECOVERY_MESSAGE;
}

export function normalizeWhatsAppNumber(rawNumber: string | undefined | null): string | null {
  const digits = (rawNumber ?? "").replace(/\D/g, "");

  // International format: country code + subscriber number, no leading zero,
  // between 8 and 15 digits (E.164 maximum).
  if (!/^[1-9]\d{7,14}$/.test(digits)) {
    return null;
  }

  return digits;
}

export function buildWhatsAppUrl(number: string, message: string) {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function getAcademyWhatsAppNumber() {
  return normalizeWhatsAppNumber(process.env.ACADEMY_WHATSAPP_NUMBER);
}

export function buildAcademyWhatsAppUrl(locale?: Locale): string | null {
  const number = getAcademyWhatsAppNumber();
  return number ? buildWhatsAppUrl(number, getWhatsAppEnrollmentMessage(locale)) : null;
}

export type AcademyWhatsAppConfig = {
  number: string | null;
  displayNumber: string | null;
  passwordRecoveryUrl: string | null;
};

export function getAcademyWhatsAppConfig(locale?: Locale): AcademyWhatsAppConfig {
  const number = getAcademyWhatsAppNumber();

  return {
    number,
    displayNumber: number ? `+${number}` : null,
    passwordRecoveryUrl: number
      ? buildWhatsAppUrl(number, getWhatsAppPasswordRecoveryMessage(locale))
      : null,
  };
}
