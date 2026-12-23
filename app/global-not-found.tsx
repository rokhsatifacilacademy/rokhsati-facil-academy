import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Cairo, Plus_Jakarta_Sans } from "next/font/google";

import ar from "@/messages/ar.json";
import es from "@/messages/es.json";

import "./globals.css";

export const instant = false;

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const locale = requestHeaders.get("x-next-intl-locale") === "es" ? "es" : "ar";
  const content = locale === "es" ? es.NotFound : ar.NotFound;
  const brand = locale === "es" ? es.Brand.name : ar.Brand.name;

  return {
    title: `${content.title} | ${brand}`,
    description: content.description,
    robots: { index: false, follow: false },
  };
}

export default async function GlobalNotFound() {
  const requestHeaders = await headers();
  const locale = requestHeaders.get("x-next-intl-locale") === "es" ? "es" : "ar";
  const content = locale === "es" ? es.NotFound : ar.NotFound;
  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${cairo.variable} ${plusJakarta.variable} h-full antialiased`}
    >
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground">
        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-1 items-center justify-center px-4 py-16 outline-none"
        >
          <div className="w-full max-w-lg rounded-xl border border-border bg-surface p-8 text-center">
            <p
              lang="es"
              dir="ltr"
              className="font-latin text-small font-semibold tracking-tight text-muted-foreground"
            >
              Rokhsati Fácil Academy
            </p>
            <p className="mt-6 font-latin text-overline font-semibold text-muted-foreground uppercase">
              {content.code}
            </p>
            <h1 className="mt-3 text-h2 font-semibold text-foreground">{content.title}</h1>
            <p className="mt-2 text-body text-muted-foreground">{content.description}</p>
            <div className="mt-6 flex justify-center">
              <Link
                href={`/${locale}`}
                className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-4 text-small font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
              >
                {content.backHome}
              </Link>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
