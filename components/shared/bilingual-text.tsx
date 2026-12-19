import * as React from "react";

import { cn } from "@/lib/utils";

type EmbeddedTextProps = Omit<React.ComponentProps<"span">, "dir" | "lang"> & {
  lang?: string;
  dir?: "ltr" | "rtl";
};

type ForcedTextProps = Omit<React.ComponentProps<"span">, "dir" | "lang">;

function LtrText({ className, lang = "es", dir = "ltr", ...props }: EmbeddedTextProps) {
  return <span lang={lang} dir={dir} className={cn("font-latin", className)} {...props} />;
}

function RtlText({ className, lang = "ar", dir = "rtl", ...props }: EmbeddedTextProps) {
  return <span lang={lang} dir={dir} className={cn("font-arabic", className)} {...props} />;
}

function SpanishText({ className, ...props }: ForcedTextProps) {
  return <LtrText lang="es" dir="ltr" className={className} {...props} />;
}

function ArabicText({ className, ...props }: ForcedTextProps) {
  return <RtlText lang="ar" dir="rtl" className={className} {...props} />;
}

type BilingualTextProps = {
  es: React.ReactNode;
  ar: React.ReactNode;
  className?: string;
  esClassName?: string;
  arClassName?: string;
  layout?: "inline" | "stacked";
};

function BilingualText({
  es,
  ar,
  className,
  esClassName,
  arClassName,
  layout = "inline",
}: BilingualTextProps) {
  return (
    <span
      className={cn(
        layout === "inline"
          ? "inline-flex flex-wrap items-baseline gap-x-2 gap-y-1"
          : "flex flex-col gap-1",
        className,
      )}
    >
      <SpanishText className={esClassName}>{es}</SpanishText>
      {layout === "inline" ? (
        <span aria-hidden="true" className="text-border">
          ·
        </span>
      ) : null}
      <ArabicText className={arClassName}>{ar}</ArabicText>
    </span>
  );
}

export { ArabicText, BilingualText, LtrText, RtlText, SpanishText };
