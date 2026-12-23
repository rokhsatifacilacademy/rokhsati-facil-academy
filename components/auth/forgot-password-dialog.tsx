"use client";

import { CircleAlert, MessageCircleQuestion } from "lucide-react";
import { useTranslations } from "next-intl";

import { LtrText } from "@/components/shared/bilingual-text";
import { WhatsAppIcon } from "@/components/shared/whatsapp-icon";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type ForgotPasswordDialogProps = {
  whatsAppNumber: string | null;
  whatsAppUrl: string | null;
};

function ForgotPasswordDialog({ whatsAppNumber, whatsAppUrl }: ForgotPasswordDialogProps) {
  const t = useTranslations("Recovery");
  const tCommon = useTranslations("Common");

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="rounded-sm text-small font-semibold text-primary underline-offset-4 transition-colors hover:text-primary-hover hover:underline"
        >
          {t("trigger")}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <span className="mb-2 flex size-11 items-center justify-center rounded-xl bg-secondary text-primary">
            <MessageCircleQuestion className="size-5" aria-hidden="true" />
          </span>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        {whatsAppUrl && whatsAppNumber ? (
          <div className="mt-1 flex flex-col gap-4">
            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-caption font-semibold text-muted-foreground uppercase">
                {t("adminLabel")}
              </p>
              <p className="mt-1 text-h3 font-semibold text-foreground">
                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <LtrText lang="en" dir="ltr" className="tabular-nums">
                    {whatsAppNumber}
                  </LtrText>
                </a>
              </p>
            </div>
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "whatsapp", size: "lg" }), "w-full")}
            >
              <WhatsAppIcon />
              <span>{t("contactButton")}</span>
            </a>
            <p className="text-caption text-muted-foreground">{t("opensWhatsApp")}</p>
            <p className="rounded-lg border border-info-border bg-info-soft p-3 text-small text-foreground">
              {t("helpNote")}
            </p>
          </div>
        ) : (
          <div
            role="status"
            className="border-warning-border mt-1 flex items-start gap-3 rounded-lg border bg-warning-soft p-4 text-small text-foreground"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <p>{t("notConfigured")}</p>
          </div>
        )}

        <DialogFooter className="mt-2">
          <DialogClose asChild>
            <button type="button" className={buttonVariants({ variant: "outline" })}>
              {tCommon("close")}
            </button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { ForgotPasswordDialog };
