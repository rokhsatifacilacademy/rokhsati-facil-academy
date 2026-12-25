import { BookOpen, PlayCircle, Smartphone } from "lucide-react";
import { getTranslations } from "next-intl/server";

import appBackgroundImage from "@/assets/herosection/app-background.webp";
import heroBackgroundImage from "@/assets/herosection/hero-background.webp";
import { HeroAudioReviews } from "@/components/public/hero-audio-reviews";
import { CourseBrowser } from "@/components/public/course-browser";
import { IntroVideo } from "@/components/public/intro-video";
import { FaqAccordion, type FaqItem } from "@/components/public/faq-accordion";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { buildAcademyWhatsAppUrl } from "@/lib/config";
import { getPublishedAudioReviews } from "@/lib/data/audio-reviews";
import { getPublishedCatalog, getStudentLearningDashboard } from "@/lib/data/academy";
import { WhatsAppIcon } from "@/components/shared/whatsapp-icon";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const instant = false;

type LessonProgressSnapshot = {
  status: string;
  progressPercent: number;
};

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale;
  const [t, exploreT, faqT, catalog, user, audioReviews] = await Promise.all([
    getTranslations("Public"),
    getTranslations("Public.explore"),
    getTranslations("Public.faq"),
    getPublishedCatalog(),
    getCurrentUser(),
    getPublishedAudioReviews(),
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

  const courseProgress = new Map<string, { completed: number; total: number }>();
  const lessonProgress = new Map<string, LessonProgressSnapshot>();
  if (user?.role === "STUDENT") {
    const dashboard = await getStudentLearningDashboard(locale);
    for (const course of dashboard.courses) {
      courseProgress.set(course.id, {
        completed: course.completedLessons,
        total: course.totalLessons,
      });
      for (const lesson of course.lessons) {
        lessonProgress.set(lesson.id, {
          status: lesson.status,
          progressPercent: lesson.progressPercent,
        });
      }
    }
  }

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
      {/* Expanded Hero section — all-in-one vertical stack */}
      <section
        id="hero"
        aria-label="Rokhsati Fácil Academy"
        className="relative w-full bg-cover bg-center overflow-x-hidden border-b border-brand-border-hairline min-h-[calc(100vh-72px)] py-10 md:py-16"
      >
        {/* Responsive hero background images */}
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <picture>
            <source
              media="(min-width: 768px)"
              srcSet={heroBackgroundImage.src}
              type="image/webp"
            />
            <img
              src={appBackgroundImage.src}
              alt=""
              aria-hidden="true"
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="h-full w-full object-cover object-center"
            />
          </picture>
        </div>

        {/* Subtle dark translucent overlay/scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 bg-gradient-to-b from-[#0A2540]/60 via-[#0A2540]/45 to-[#0A2540]/70"
        />

        {/* Exact Vertical Stack Inside the Hero */}
        <div className="relative z-10 w-full max-w-md md:max-w-6xl mx-auto px-4 flex flex-col items-center gap-5 md:gap-10">
          {/* 1. Top — "Avis des étudiants" (Glassmorphic Audio Review Cards) */}
          <HeroAudioReviews reviews={audioReviews} />

          {/* 2. Middle-Top — Presentation Video Player */}
          <IntroVideo
            src={
              freeLesson
                ? `/api/lessons/${encodeURIComponent(freeLesson.id)}/play`
                : "/assets/VideoTa3rif.mp4"
            }
            poster={freeLesson?.thumbnailUrl ?? undefined}
            ariaLabel={t("introVideo.headline")}
          />

          {/* 3. Middle-Bottom — Disclaimer Text */}
          <p className="bg-[#0A2540]/55 backdrop-blur-sm border border-white/15 px-4 py-1.5 md:px-5 md:py-2 rounded-full text-[11px] leading-snug md:text-sm text-white/95 font-medium text-center max-w-xs md:max-w-none mx-auto">
            Contenu de pratique académique. Ce ne sont pas des questions officielles de la DGT.
          </p>

          {/* 4. Bottom — Two CTA Buttons Side by Side */}
          <div className="flex flex-col md:flex-row flex-wrap items-center justify-center gap-3 md:gap-4 w-full">
            <Link
              href={freeLessonCtaHref}
              className="w-full max-w-xs md:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 font-semibold shadow-lg bg-[#FFC400] text-[#0A2540] hover:bg-[#FFC400]/90 transition-colors"
            >
              <PlayCircle className="size-5 shrink-0" aria-hidden="true" />
              <span>Essayez une leçon gratuite</span>
            </Link>
            {whatsappEnrollmentUrl ? (
              <a
                href={whatsappEnrollmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full max-w-xs md:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 font-semibold shadow-lg bg-[#25D366] text-white hover:bg-[#22c35e] transition-colors"
              >
                <WhatsAppIcon />
                <span>Inscription via WhatsApp</span>
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* "How We Learn" band: #learn — 3 cards + comparison table */}
      <section
        id="learn"
        aria-labelledby="learn-title"
        className="scroll-mt-24 border-b border-brand-border-hairline bg-brand-surface-white py-16 sm:py-20"
      >
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <h2 id="learn-title" className="text-h1 font-extrabold tracking-tight text-brand-navy-deep sm:text-display">
              <span className="block text-brand-navy-deep">{t("howItWorks.titleLead")}</span>
              <span className="block text-brand-navy-deep">{t("howItWorks.titleAccent")}</span>
            </h2>
            <p className="mx-auto mt-6 max-w-2xl text-body-lg text-brand-text-muted-slate sm:mt-8">
              {t("howItWorks.description")}
            </p>
          </div>

          <ul className="mt-14 grid gap-6 sm:grid-cols-3 text-center">
            {[
              {
                title: t("learnBand.cards.course.title"),
                description: t("learnBand.cards.course.description"),
                strip: "border-brand-yellow-gold",
                badgeBg: "bg-brand-yellow-gold/10",
                badgeText: "text-brand-yellow-gold-hover",
                icon: (
                  <PlayCircle className="size-5" aria-hidden="true" />
                ),
              },
              {
                title: t("learnBand.cards.book.title"),
                description: t("learnBand.cards.book.description"),
                strip: "border-brand-navy-deep",
                badgeBg: "bg-brand-navy-deep/10",
                badgeText: "text-brand-navy-deep",
                icon: (
                  <BookOpen className="size-5" aria-hidden="true" />
                ),
              },
              {
                title: t("learnBand.cards.app.title"),
                description: t("learnBand.cards.app.description"),
                strip: "border-brand-emerald",
                badgeBg: "bg-brand-emerald/10",
                badgeText: "text-brand-emerald",
                icon: (
                  <Smartphone className="size-5" aria-hidden="true" />
                ),
              },
            ].map((card, idx) => (
              <li
                key={card.title}
                className="flex flex-col rounded-2xl border border-brand-border-hairline bg-brand-surface-white shadow-sm hover:shadow-md transition-shadow overflow-hidden"
              >
                <div className={cn("h-1 w-full", card.strip)} />
                <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-lg">
                  {card.icon}
                </div>
                <h3 className="text-h3 font-semibold text-brand-navy-deep">
                  {card.title}
                </h3>
                <p className="mt-5 text-small text-brand-text-muted-slate">
                  {card.description}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-14">
            <div
              className={cn(
                "rounded-2xl border border-brand-border-hairline bg-brand-surface-white shadow-sm overflow-hidden",
              )}
            >
              <table className="w-full text-sm text-left rtl:text-right">
                <thead>
                  <tr>
                    <th className="bg-slate-50/90 px-4 py-3 font-semibold text-brand-text-muted-slate">
                      {t("learnBand.table.headerTest")}
                    </th>
                    <th className="bg-slate-50/90 px-4 py-3 font-semibold text-brand-text-muted-slate">
                      {t("learnBand.table.headerCorrection")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="hover:bg-brand-section-tint/50 transition-colors">
                    <td className="border-t border-brand-border-hairline px-4 py-4">
                      <span lang="es" dir="ltr" className="mr-2">
                        {t("learnBand.table.termVocab")}
                      </span>
                      — {t("learnBand.table.row1Test")}
                    </td>
                    <td className="border-t border-brand-border-hairline px-4 py-4">
                      {t("learnBand.table.row1Correction")}
                    </td>
                  </tr>
                  <tr className="hover:bg-brand-section-tint/50 transition-colors">
                    <td className="border-t border-brand-border-hairline px-4 py-4">
                      {locale === "ar" ? (
                        <>
                          <span lang="es" dir="ltr" className="mr-2">
                            {t("learnBand.table.termTestPerLesson")}
                          </span>
                          — {t("learnBand.table.row2Test")}
                        </>
                      ) : (
                        t("learnBand.table.row2Test")
                      )}
                    </td>
                    <td className="border-t border-brand-border-hairline px-4 py-4">
                      {t("learnBand.table.row2Correction")}
                    </td>
                  </tr>
                  <tr className="hover:bg-brand-section-tint/50 transition-colors">
                    <td className="border-t border-brand-border-hairline px-4 py-4">
                      <span lang="es" dir="ltr" className="mr-2">
                        {t("learnBand.table.termDgt")}
                      </span>
                      — {t("learnBand.table.row3Test")}
                    </td>
                    <td className="border-t border-brand-border-hairline px-4 py-4">
                      {t("learnBand.table.row3Correction")}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Course catalog & drill-down: #courses */}
      <section
        id="courses"
        aria-labelledby="courses-title"
        className="scroll-mt-24 border-b border-brand-border-hairline bg-brand-section-tint py-16 sm:py-20"
      >
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-full border border-brand-border-hairline bg-brand-surface-white px-3 py-1 text-caption font-semibold uppercase tracking-wider",
                "text-brand-text-muted-slate",
              )}
            >
              {exploreT("eyebrow")}
            </p>
            <h2 id="courses-title" className="mt-6 text-h1 font-extrabold tracking-tight text-brand-navy-deep sm:mt-8 sm:text-display">
              {exploreT("title")}
            </h2>
            <p className="mx-auto mt-6 max-w-2xl text-body-lg text-brand-text-muted-slate sm:mt-8 text-center">
              {exploreT("description")}
            </p>
          </div>
          <CourseBrowser
            courses={catalog.courses}
            courseProgress={courseProgress}
            lessonProgress={lessonProgress}
          />
        </div>
      </section>

      {/* FAQ: single-column accessible accordion */}
      <section
        id="faq"
        aria-labelledby="faq-title"
        className="scroll-mt-24 border-b border-brand-border-hairline bg-brand-surface-white py-16 sm:py-20"
      >
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center mb-10">
            <p
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-full border border-brand-border-hairline bg-brand-section-tint/60 px-3 py-1 text-caption font-semibold uppercase tracking-wider",
                "text-brand-text-muted-slate",
              )}
            >
              {faqT("eyebrow")}
            </p>
            <h2 id="faq-title" className="mt-6 text-h1 font-extrabold tracking-tight text-brand-navy-deep sm:mt-8 sm:text-display">
              {faqT("title")}
            </h2>
            <p className="mx-auto mt-6 max-w-xl text-body-lg text-brand-text-muted-slate sm:mt-8">
              {faqT("description")}
            </p>
          </div>
          <FaqAccordion items={faqItems} label={faqT("title")} />
        </div>
      </section>
    </>
  );
}
