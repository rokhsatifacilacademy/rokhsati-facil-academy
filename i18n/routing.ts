import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["ar", "es", "fr"],
  defaultLocale: "ar",
  localePrefix: "always",
  localeDetection: true,
});

export type Locale = (typeof routing.locales)[number];
