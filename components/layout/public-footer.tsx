import { io } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";

import { WhatsAppIcon } from "@/components/shared/whatsapp-icon";
import { buttonVariants } from "@/components/ui/button";
import { buildAcademyWhatsAppUrl } from "@/lib/config";
import { cn } from "@/lib/utils";

async function PublicFooter() {
  const locale = await getLocale();
  const [t, finalCtaT] = await Promise.all([
    getTranslations("Public.footer"),
    getTranslations("Public.finalCta"),
  ]);
  const whatsappUrl = buildAcademyWhatsAppUrl(locale);

  // The copyright year is request-time data, so read it after marking the render dynamic.
  await io();
  const year = new Date().getFullYear();

  return (
    <footer
      className={cn(
        "border-t-4 border-brand-yellow-gold bg-brand-navy-deep",
        "relative overflow-hidden",
      )}
    >
      {/* Subtle atmospheric edge depth: ultra-faint curved motif at low opacity */}
      <div
        aria-hidden="true"
        className="absolute -top-[60px] -right-[100px] w-[300px] h-[300px] rounded-full bg-brand-yellow-gold/10 blur-[100px] pointer-events-none"
      />
      <div className="container-page py-12 sm:py-16 text-center relative z-10">
        <h2 className="text-h2 font-semibold text-brand-surface-white">
          {finalCtaT("title")}
        </h2>
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              buttonVariants({ variant: "whatsapp", size: "lg" }),
              "mt-8 sm:mt-10 rounded-xl shadow-md",
            )}
          >
            <WhatsAppIcon />
            <span>{finalCtaT("cta")}</span>
          </a>
        ) : null}
        <p className="mt-8 text-white/70 sm:mt-10">{t("copyright", { year })}</p>
        <p className="mt-2 text-sm text-white/60">{t("languageNote")}</p>
      </div>
    </footer>
  );
}

export { PublicFooter };
