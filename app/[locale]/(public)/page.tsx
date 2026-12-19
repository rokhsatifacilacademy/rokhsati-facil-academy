import { ArrowRight, BookOpen, Info, PlayCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";

import desktopHeroImage from "@/assets/herosection/desktop.jpeg";
import mobileHeroImage from "@/assets/herosection/mobile.jpeg";
import { FaqAccordion, type FaqItem } from "@/components/public/faq-accordion";
import { HowItWorks } from "@/components/public/how-it-works";
import { WhatsAppIcon } from "@/components/shared/whatsapp-icon";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { buildAcademyWhatsAppUrl } from "@/lib/config";
import { getPublishedCatalog, type CatalogCourse } from "@/lib/data/academy";
import { cn } from "@/lib/utils";

export const instant = false;

export default async function LandingPage() {
  const [t, exploreT, faqT, finalCtaT, catalog, user] = await Promise.all([
    getTranslations("Public"),
    getTranslations("Public.explore"),
    getTranslations("Public.faq"),
    getTranslations("Public.finalCta"),
    getPublishedCatalog(),
    getCurrentUser(),
  ]);
  const whatsappEnrollmentUrl = buildAcademyWhatsAppUrl();
  const freeLesson = catalog.freeLesson;
  const freeLessonCtaHref = user
    ? user.role === "ADMIN"
      ? "/admin/lessons"
      : "/dashboard"
    : freeLesson
      ? `/courses/${freeLesson.id}`
      : "/courses";

  const featuredCourses = catalog.courses.slice(0, 3);
  const faqItems: FaqItem[] = [
    {
      id: "beginners",
      question: faqT("items.beginners.question"),
      answer: faqT("items.beginners.answer"),
    },
    {
      id: "darija",
      question: faqT("items.darija.question"),
      answer: faqT("items.darija.answer"),
    },
    {
      id: "phone",
      question: faqT("items.phone.question"),
      answer: faqT("items.phone.answer"),
    },
    {
      id: "activate",
      question: faqT("items.activate.question"),
      answer: faqT("items.activate.answer"),
    },
    {
      id: "free",
      question: faqT("items.free.question"),
      answer: faqT("items.free.answer"),
    },
    {
      id: "contact",
      question: faqT("items.contact.question"),
      answer: faqT("items.contact.answer"),
    },
  ];

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden border-b border-border bg-brand-navy">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-cover bg-center md:block"
          style={{ backgroundImage: `url("${desktopHeroImage.src}")` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center md:hidden"
          style={{ backgroundImage: `url("${mobileHeroImage.src}")` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(to_right,rgba(4,19,36,0.92)_0%,rgba(6,38,77,0.76)_30%,rgba(6,38,77,0.28)_58%,rgba(6,38,77,0)_82%)] md:block rtl:bg-[linear-gradient(to_left,rgba(4,19,36,0.92)_0%,rgba(6,38,77,0.76)_30%,rgba(6,38,77,0.28)_58%,rgba(6,38,77,0)_82%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(4,19,36,0.9)_0%,rgba(6,38,77,0.74)_55%,rgba(6,38,77,0.48)_100%)] md:hidden"
        />
        <div className="relative z-10 container-page grid gap-12 py-14 sm:py-20 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-16 lg:py-24">
          <div className="max-w-2xl">
            <h1 className="mt-4 text-h1 font-semibold text-white [text-shadow:0_2px_18px_rgba(4,19,36,0.45)] sm:text-display">
              {t("hero.title")}
            </h1>
            <p className="mt-6 max-w-xl text-body-lg text-white/85 [text-shadow:0_1px_10px_rgba(4,19,36,0.35)]">
              {t("hero.description")}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href={freeLessonCtaHref}
                className={buttonVariants({ variant: "accent", size: "lg" })}
              >
                <PlayCircle className="size-4" aria-hidden="true" />
                <span>{t("hero.freeTrialCta")}</span>
              </Link>

              {whatsappEnrollmentUrl ? (
                <a
                  href={whatsappEnrollmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "whatsapp", size: "lg" })}
                >
                  <WhatsAppIcon />
                  <span>{t("hero.whatsappCta")}</span>
                </a>
              ) : null}
            </div>
            {!whatsappEnrollmentUrl ? (
              <p
                role="note"
                className="mt-4 max-w-xl rounded-lg border border-white/20 bg-white/10 p-3 text-caption text-white/90 backdrop-blur-sm"
              >
                {t("hero.whatsappUnavailable")}
              </p>
            ) : null}
            <p className="mt-6 flex max-w-xl items-start gap-2 text-caption text-white/80">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{t("hero.note")}</span>
            </p>
          </div>
        </div>
      </section>

      {/* Explore courses */}
      <section
        id="courses"
        aria-labelledby="courses-title"
        className="scroll-mt-24 border-b border-border bg-background py-16 sm:py-20"
      >
        <div className="container-page">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <SectionHeader
              id="courses-title"
              eyebrow={exploreT("eyebrow")}
              title={exploreT("title")}
              description={exploreT("description")}
            />
            <Link
              href="/courses"
              className={cn(buttonVariants({ variant: "outline" }), "self-start lg:self-auto")}
            >
              <span>{exploreT("viewAll")}</span>
              <ArrowRight className="flip-in-rtl" aria-hidden="true" />
            </Link>
          </div>

          {featuredCourses.length === 0 ? (
            <Card className="mt-10 flex flex-col items-center gap-4 p-8 text-center sm:p-12">
              <span
                aria-hidden="true"
                className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
              >
                <BookOpen className="size-5" />
              </span>
              <h3 className="text-h3 font-semibold text-foreground">{exploreT("emptyTitle")}</h3>
              <p className="max-w-md text-small text-muted-foreground">{exploreT("emptyBody")}</p>
            </Card>
          ) : (
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featuredCourses.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  labels={{
                    lessons: exploreT("lessonsCount", { count: course.totalLessons }),
                    free: exploreT("freeCount", { count: course.availableLessons }),
                    view: exploreT("viewCourse"),
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        aria-labelledby="how-it-works-title"
        className="relative scroll-mt-24 overflow-hidden border-b border-border bg-surface"
      >
        <HowItWorks />
      </section>

      {/* FAQ */}
      <section
        id="faq"
        aria-labelledby="faq-title"
        className="scroll-mt-24 border-b border-border bg-background py-16 sm:py-20"
      >
        <div className="container-page grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <SectionHeader
              id="faq-title"
              eyebrow={faqT("eyebrow")}
              title={faqT("title")}
              description={faqT("description")}
            />
            {whatsappEnrollmentUrl ? (
              <a
                href={whatsappEnrollmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: "whatsapp", size: "sm" }), "mt-6")}
              >
                <WhatsAppIcon />
                <span>{faqT("contactCta")}</span>
              </a>
            ) : null}
          </div>
          <FaqAccordion items={faqItems} label={faqT("title")} />
        </div>
      </section>

      {/* Final CTA */}
      <section
        id="trial"
        aria-labelledby="final-cta-title"
        className="scroll-mt-24 bg-brand-navy py-16 sm:py-20 lg:py-24"
      >
        <div className="container-page">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <p className="text-overline font-semibold text-accent uppercase">
              {finalCtaT("eyebrow")}
            </p>
            <h2
              id="final-cta-title"
              className="mt-4 text-h1 font-semibold text-white sm:text-display"
            >
              {finalCtaT("title")}
            </h2>
            <p className="mt-5 max-w-2xl text-body-lg text-white/85">{finalCtaT("description")}</p>
            <div className="mt-8">
              <Link
                href={freeLessonCtaHref}
                className={buttonVariants({ variant: "accent", size: "lg" })}
              >
                <PlayCircle className="size-4" aria-hidden="true" />
                <span>{finalCtaT("cta")}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

type SectionHeaderProps = {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
};

function SectionHeader({ id, eyebrow, title, description }: SectionHeaderProps) {
  return (
    <div className="max-w-2xl">
      <p className="text-overline font-semibold text-primary uppercase">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-h2 font-semibold text-foreground">
        {title}
      </h2>
      <p className="mt-4 text-body-lg text-muted-foreground">{description}</p>
    </div>
  );
}

type CourseCardProps = {
  course: CatalogCourse;
  labels: {
    lessons: string;
    free: string;
    view: string;
  };
};

function CourseCard({ course, labels }: CourseCardProps) {
  const thumbnailUrl = course.lessons.find((lesson) => lesson.thumbnailUrl)?.thumbnailUrl ?? null;

  return (
    <li>
      <Card className="group flex h-full flex-col overflow-hidden transition-colors hover:border-primary/30">
        <div className="relative aspect-video w-full overflow-hidden bg-secondary">
          {thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumbnailUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex size-full items-center justify-center bg-secondary text-primary"
            >
              <BookOpen className="size-10" />
            </div>
          )}
          {course.availableLessons > 0 ? (
            <span className="absolute start-3 top-3">
              <Badge variant="success">{labels.free}</Badge>
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col p-5 sm:p-6">
          <h3 className="text-h3 font-semibold text-foreground">{course.title}</h3>
          {course.description ? (
            <p className="mt-2 line-clamp-2 flex-1 text-small text-muted-foreground">
              {course.description}
            </p>
          ) : (
            <div className="flex-1" />
          )}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <span className="inline-flex items-center gap-1.5 text-caption text-muted-foreground">
              <PlayCircle className="size-3.5" aria-hidden="true" />
              {labels.lessons}
            </span>
            <Link
              href={`/courses#course-${course.id}`}
              className="inline-flex items-center gap-1.5 rounded-sm text-small font-semibold text-primary transition-colors hover:text-primary-hover"
            >
              <span>{labels.view}</span>
              <ArrowRight className="flip-in-rtl size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </Card>
    </li>
  );
}
