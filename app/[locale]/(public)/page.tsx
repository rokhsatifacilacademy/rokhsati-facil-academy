import { BookOpen, PlayCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";

import appBackgroundImage from "@/assets/herosection/app-background.webp";
import heroBackgroundImage from "@/assets/herosection/hero-background.webp";
import AudioReviewCarousel from "@/components/public/audio-review-carousel";
import { CourseBrowser } from "@/components/public/course-browser";
import { IntroVideo } from "@/components/public/intro-video";
import { FaqAccordion, type FaqItem } from "@/components/public/faq-accordion";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { buildAcademyWhatsAppUrl } from "@/lib/config";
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
  const [t, exploreT, faqT, catalog, user] = await Promise.all([
    getTranslations("Public"),
    getTranslations("Public.explore"),
    getTranslations("Public.faq"),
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
      {/* Top section: #reviews — Student audio reviews first, then hero statement, video, dual CTA */}
      <section
        id="reviews"
        aria-labelledby="reviews-title"
        className="relative overflow-hidden border-b border-brand-border-hairline py-16 sm:py-20"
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
        {/* Gradient overlay — full brightness image underneath, dark tint on top */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10"
          style={{
            backgroundImage:
              "linear-gradient(180deg, rgba(11, 34, 57, 0.92) 0%, rgba(6, 38, 77, 0.76) 30%, rgba(6, 38, 77, 0.28) 58%, rgba(6, 38, 77, 0) 82%)",
          }}
        />
        <div className="relative z-20 container-page">
          {/* 1. Student audio reviews carousel (placed first, no autoplay) */}
          <AudioReviewCarousel />

          {/* 2. Hero: centered motivational statement */}
          <div className="mt-16 mx-auto max-w-2xl text-center">
           
            <h2
              id="reviews-title"
              className="mt-6 text-h1 font-extrabold tracking-tight text-white sm:mt-8 sm:text-display"
            >
              {t("hero.title")}
            </h2>
            <p className="mx-auto mt-6 max-w-2xl text-body-lg text-white/90 sm:mt-8">
              {t("hero.description")}
            </p>
          </div>

          {/* 3. Intro video block (centered 16:9 frame, centered play control, no autoplay) */}
          {freeLesson ? (
            <div className="mt-16 flex justify-center">
              <IntroVideo
                src={`/api/lessons/${encodeURIComponent(freeLesson.id)}/play`}
                poster={freeLesson.thumbnailUrl ?? undefined}
                title={t("introVideo.headline")}
                ariaLabel={t("hero.freeLessonVideoLabel", {
                  title: freeLesson.title,
                })}
              />
            </div>
          ) : null}

          {/* 4. Dual CTA row (free first lesson + WhatsApp) */}
          <div className="mt-16 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6">
            <Link
              href={freeLessonCtaHref}
              className={cn(
                buttonVariants({ variant: "accent", size: "lg" }),
                "rounded-xl bg-brand-yellow-gold text-brand-navy-deep shadow-sm",
                "hover:bg-brand-yellow-gold-hover hover:shadow-md transition-colors",
              )}
            >
              <PlayCircle className="size-4" aria-hidden="true" />
              <span>{t("hero.freeTrialCta")}</span>
            </Link>
            {whatsappEnrollmentUrl ? (
              <a
                href={whatsappEnrollmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  buttonVariants({ variant: "whatsapp", size: "lg" }),
                  "rounded-xl shadow-sm",
                  "hover:shadow-md transition-colors",
                )}
              >
                <WhatsAppIcon />
                <span>{t("hero.whatsappCta")}</span>
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* Academy introduction video (Ta3rifi): #intro */}
      <section
        id="intro"
        aria-labelledby="intro-title"
        className="scroll-mt-24 border-b border-brand-border-hairline bg-brand-surface-white py-16 sm:py-20"
      >
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center mb-10">
            <h2
              id="intro-title"
              className="text-h1 font-extrabold tracking-tight text-brand-navy-deep sm:text-display"
            >
              {t("introVideo.headline")}
            </h2>
            <p className="mx-auto mt-6 max-w-2xl text-body-lg text-brand-text-muted-slate sm:mt-8">
              {t("introVideo.label")}
            </p>
          </div>
          <div className="mt-16 flex justify-center">
            <div
              className={cn(
                "relative mx-auto aspect-[16/9] w-full max-w-[720px] overflow-hidden rounded-xl border border-border bg-secondary shadow-sm",
              )}
            >
              <video
                id="intro-video-player"
                src="/assets/VideoTa3rif.mp4"
                playsInline
                preload="metadata"
                controls
                aria-label={t("introVideo.headline")}
                className="size-full object-contain object-center"
              />
            </div>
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
                  <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24">
                    <path
                      fill="currentColor"
                      d="M12 2a10 10 0 00-3.16 19.46c.47.13.65-.29.43-.7l-1.6-3.16c-.2-.4-.62-.4-.85-.17l-2.7 1.48c-.35.18-.79.06-.96-.43l-.64-2.36c-.13-.5.28-1.01.74-1.08l3.72-.55c.45-.07.72-.53.55-.94l-1.17-2.79c-.18-.43-.47-.78-.85-.93l-2.19-.86c-.3-.12-.6-.03-.79.21l-1.12 1.45c-.21.27-.18.68.06.88l2.75 2.23c.34.28.85.28 1.19 0l2.75-2.23c.25-.2.27-.61.06-.88l-1.12-1.45c-.19-.24-.49-.33-.79-.21l-2.19.86c-.38.15-.67.5-.85.93l-1.17 2.79c-.17.41.1.87.55.94l3.72.55c.46.07.87-.58.74-1.08l-.64-2.36c-.17-.49-.61-.61-.96-.43l-2.7-1.48c-.23-.23-.65-.23-.85.17l-1.6 3.16c-.2.41-.04.83.43.7A9.95 9.95 0 0022 12c0-5.52-4.48-10-10-10z"
                    />
                  </svg>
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
