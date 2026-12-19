"use client";

import * as React from "react";
import { Check, Copy, KeyRound, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import { LtrText } from "@/components/shared/bilingual-text";
import { Button } from "@/components/ui/button";

type TempPasswordPanelProps = {
  tempPassword: string;
  onDone?: () => void;
};

function TempPasswordPanel({ tempPassword, onDone }: TempPasswordPanelProps) {
  const t = useTranslations("Admin.tempPassword");
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3 rounded-lg border border-success-border bg-success-soft p-4 text-small text-foreground">
        <KeyRound className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
        <div>
          <p className="font-semibold">{t("title")}</p>
          <p className="mt-1 text-muted-foreground">{t("description")}</p>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-background p-4">
        <p className="text-caption font-semibold text-muted-foreground uppercase">{t("label")}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <LtrText
            lang="en"
            dir="ltr"
            className="rounded-md border border-border bg-surface px-3 py-2 font-mono text-h3 font-semibold tracking-wide text-foreground select-all"
          >
            {tempPassword}
          </LtrText>
          <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            <span>{copied ? t("copied") : t("copy")}</span>
          </Button>
        </div>
      </div>

      <p className="border-warning-border flex items-start gap-2 rounded-lg border bg-warning-soft p-3.5 text-small text-foreground">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
        <span>{t("warning")}</span>
      </p>

      {onDone ? (
        <div className="flex justify-end">
          <Button type="button" onClick={onDone}>
            {t("done")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export { TempPasswordPanel };
