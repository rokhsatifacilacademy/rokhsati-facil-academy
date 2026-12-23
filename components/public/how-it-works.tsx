"use client";

import * as React from "react";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";

import brandSymbol from "@/assets/05-symbol-transparent.png";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const steps = ["vocabulary", "darija", "video", "practice"] as const;

const revealTransition =
  "transition-[opacity,translate] duration-700 ease-out motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none";

function HowItWorks() {
  const t = useTranslations("Public.howItWorks");
  const brand = useTranslations("Brand");
  const sectionRef = React.useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = React.useState<ReadonlySet<string>>(() => new Set());

  React.useEffect(() => {
    const root = sectionRef.current;
    if (!root) {
      return;
    }

    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-how-it-works-reveal]"));
    if (targets.length === 0) {
      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      const frame = window.requestAnimationFrame(() => {
        setRevealed(
          new Set(
            targets
              .map((target) => target.dataset.howItWorksReveal)
              .filter((key): key is string => Boolean(key)),
          ),
        );
      });

      return () => window.cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleKeys = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => (entry.target as HTMLElement).dataset.howItWorksReveal)
          .filter((key): key is string => Boolean(key));

        if (visibleKeys.length === 0) {
          return;
        }

        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            observer.unobserve(entry.target);
          }
        });

        setRevealed((current) => {
          const next = new Set(current);
          visibleKeys.forEach((key) => next.add(key));
          return next;
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
    );

    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, []);

  function revealClass(key: string) {
    return cn(
      revealTransition,
      revealed.has(key) ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
    );
  }

  return (
    <div ref={sectionRef} className="relative">
      <noscript>
        <style>{`[data-how-it-works-reveal]{opacity:1!important;translate:none!important}`}</style>
      </noscript>

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -end-40 -top-56 size-[26rem] rounded-full bg-muted/60 sm:-end-32 sm:-top-72 sm:size-[34rem] sm:bg-muted/70" />
        <div className="absolute start-[-4rem] top-24 hidden size-[15rem] rounded-full bg-muted/40 sm:block" />
        <div className="absolute -end-28 -bottom-48 size-[20rem] rounded-full bg-muted/50 sm:size-[24rem]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-[96rem] flex-col items-center px-5 pt-16 pb-20 sm:px-8 sm:pt-20 sm:pb-24 lg:px-10 lg:pb-28 2xl:px-16 2xl:pt-20 2xl:pb-48">
        <div
          data-how-it-works-reveal="header"
          className={cn("flex w-full flex-col items-center", revealClass("header"))}
        >
          <div className="relative h-12 w-[100px] overflow-hidden sm:h-14 sm:w-[116px]">
            <Image
              src={brandSymbol}
              alt={brand("name")}
              width={640}
              height={640}
              sizes="(min-width: 640px) 116px, 100px"
              className="size-full object-cover"
            />
          </div>

          <h2
            id="how-it-works-title"
            className="mt-9 text-center text-[2.125rem] leading-[1.15] font-bold tracking-[-0.02em] text-primary sm:mt-11 sm:text-[2.75rem] md:text-[3rem] lg:text-[3.375rem] xl:text-[3.75rem] xl:leading-[1.12]"
          >
            <span className="block text-primary">{t("titleLead")}</span>
            <span className="block text-muted-foreground">{t("titleAccent")}</span>
          </h2>

          <p className="mt-4 max-w-[44rem] text-center text-[1.0625rem] leading-[1.55] font-medium text-muted-foreground sm:mt-5 sm:text-[1.1875rem] md:text-[1.25rem] lg:text-[1.375rem] xl:text-[1.625rem] xl:leading-[1.4]">
            {t("description")}
          </p>
        </div>

        <ol className="mt-8 grid w-full grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4 xl:gap-8 2xl:mt-[34px] 2xl:gap-10">
          {steps.map((key, index) => (
            <li
              key={key}
              data-how-it-works-reveal={`step-${key}`}
              style={{ transitionDelay: `${index * 80}ms` }}
              className={cn(
                "flex h-full flex-col rounded-[26px] border border-border bg-surface p-6",
                revealClass(`step-${key}`),
              )}
            >
              <span
                aria-hidden="true"
                className="inline-flex h-11 w-[46px] shrink-0 items-center justify-center rounded-[14px] bg-muted text-xl leading-none font-semibold text-primary"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-3.5 text-xl leading-[1.3] font-bold tracking-[-0.02em] text-primary sm:text-[1.375rem] 2xl:text-[1.5rem]">
                {t(`steps.${key}.title`)}
              </h3>
              <p className="mt-3.5 text-base leading-[1.55] text-muted-foreground sm:text-[1.0625rem] 2xl:text-[1.125rem] 2xl:leading-[1.5]">
                {t(`steps.${key}.description`)}
              </p>
            </li>
          ))}
        </ol>

        <div
          data-how-it-works-reveal="cta"
          style={{ transitionDelay: "320ms" }}
          className={cn(
            "group relative mt-11 inline-flex max-w-full sm:mt-12 2xl:mt-14",
            revealClass("cta"),
          )}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 -bottom-[5px] rounded-full bg-accent"
          />
          <Link
            href="/courses"
            className="relative inline-flex h-16 max-w-full min-w-[252px] items-center justify-center gap-5 rounded-full bg-primary px-8 text-center text-lg font-semibold text-primary-foreground transition-colors duration-200 hover:bg-primary-hover sm:text-xl"
          >
            <span>{t("cta")}</span>
            <ArrowRight
              className="flip-in-rtl size-5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 rtl:group-hover:-translate-x-0.5"
              strokeWidth={2}
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </div>
  );
}

export { HowItWorks };
