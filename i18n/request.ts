import { hasLocale, type Formats } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { notFound } from "next/navigation";
import * as rootParams from "next/root-params";

import { routing } from "./routing";

export const formats = {
  dateTime: {
    short: {
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  },
  number: {
    integer: {
      maximumFractionDigits: 0,
    },
    percent: {
      style: "percent",
      maximumFractionDigits: 0,
    },
  },
} satisfies Formats;

export default getRequestConfig(async ({ locale }) => {
  if (!locale) {
    const paramValue = await rootParams.locale();

    if (!hasLocale(routing.locales, paramValue)) {
      notFound();
    }

    locale = paramValue;
  }

  const messages = {
    ar: (await import("../messages/ar.json")).default,
    es: (await import("../messages/es.json")).default,
    fr: (await import("../messages/fr.json")).default,
  }[locale];

  return {
    locale,
    messages,
    formats,
    timeZone: "Africa/Casablanca",
  };
});
