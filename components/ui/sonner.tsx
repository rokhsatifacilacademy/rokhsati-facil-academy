"use client";

import { useLocale, useTranslations } from "next-intl";
import { Toaster as Sonner, type ToasterProps } from "sonner";

function Toaster({ className, toastOptions, ...props }: ToasterProps) {
  const locale = useLocale();
  const t = useTranslations("Common");

  return (
    <Sonner
      theme="light"
      position="bottom-center"
      dir={locale === "ar" ? "rtl" : "ltr"}
      closeButton
      containerAriaLabel={t("notifications")}
      className={className}
      toastOptions={{
        closeButtonAriaLabel: t("dismiss"),
        classNames: {
          toast: "border-border bg-surface text-foreground shadow-md",
          title: "text-small font-semibold text-foreground",
          description: "text-caption text-muted-foreground",
          actionButton: "bg-primary text-primary-foreground",
          cancelButton: "bg-muted text-foreground",
          closeButton: "border-border bg-surface text-foreground",
        },
        ...toastOptions,
      }}
      {...props}
    />
  );
}

export { Toaster };
