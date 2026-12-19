/**
 * Central academy configuration.
 *
 * ACADEMY_WHATSAPP_NUMBER is the single source for every WhatsApp link. It
 * must contain the international number with country code and digits only
 * (for example 2126XXXXXXXX). When it is missing or invalid, no fake number is
 * generated: callers display a safe "not configured" message instead.
 */
const WHATSAPP_ENROLLMENT_MESSAGE =
  "السلام عليكم، بغيت ننخرط فالمنصة ونسجل باش نبدا التحضير لامتحان رخصة السياقة.";

/** Exact prefilled Spanish message required for the password-recovery flow. */
export const WHATSAPP_PASSWORD_RECOVERY_MESSAGE =
  "Hola, he olvidado mi contraseña y necesito ayuda para recuperar el acceso a mi cuenta de Rokhsati Fácil Academy.";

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

export function buildAcademyWhatsAppUrl(message = WHATSAPP_ENROLLMENT_MESSAGE): string | null {
  const number = getAcademyWhatsAppNumber();
  return number ? buildWhatsAppUrl(number, message) : null;
}

export type AcademyWhatsAppConfig = {
  number: string | null;
  displayNumber: string | null;
  passwordRecoveryUrl: string | null;
};

export function getAcademyWhatsAppConfig(): AcademyWhatsAppConfig {
  const number = getAcademyWhatsAppNumber();

  return {
    number,
    displayNumber: number ? `+${number}` : null,
    passwordRecoveryUrl: number
      ? buildWhatsAppUrl(number, WHATSAPP_PASSWORD_RECOVERY_MESSAGE)
      : null,
  };
}
