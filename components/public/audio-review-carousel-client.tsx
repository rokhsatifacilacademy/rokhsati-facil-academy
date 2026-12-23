"use client";

import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, Volume2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import type { AudioReview } from "@/lib/data/audio-reviews";
import { cn } from "@/lib/utils";

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function countryCodeToFlag(code: string): string {
  const upper = code.trim().toUpperCase();
  if (upper.length !== 2) return "";
  const first = upper.codePointAt(0);
  const second = upper.codePointAt(1);
  if (!first || !second) return "";
  return String.fromCodePoint(first + 127397, second + 127397);
}

const WAVEFORM_BARS = [
  30, 55, 40, 85, 50, 95, 35, 70, 80, 45, 65, 90, 55, 40, 75, 50, 85, 35, 65, 50, 75, 45, 80, 60,
];

export function AudioReviewCarouselClient({ reviews }: { reviews: AudioReview[] }) {
  const locale = useLocale();
  const t = useTranslations("Public.audioReviews");
  const isRtl = locale === "ar";

  const [activeIndex, setActiveIndex] = useState(0);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const signedUrlCacheRef = useRef<Map<string, string>>(new Map());

  const count = reviews.length;

  const uniquePermits = useMemo(
    () => Array.from(new Set(reviews.map((r) => r.permitType))),
    [reviews],
  );

  const goTo = useCallback(
    (index: number) => {
      if (count === 0) return;
      const next = ((index % count) + count) % count;
      setActiveIndex(next);
    },
    [count],
  );

  const goPrev = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo]);
  const goNext = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleTogglePlay = async (review: AudioReview) => {
    if (playingId === review.id && audioRef.current) {
      audioRef.current.pause();
      setPlayingId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    setLoadingId(review.id);
    try {
      let src = signedUrlCacheRef.current.get(review.id);
      if (!src) {
        const res = await fetch(`/api/audio-reviews/${review.id}/play`);
        if (!res.ok) {
          setLoadingId(null);
          return;
        }
        const payload = (await res.json()) as {
          signedUrl?: string;
          data?: { signedUrl?: string };
        };
        src = payload.signedUrl ?? payload.data?.signedUrl;
        if (!src) {
          setLoadingId(null);
          return;
        }
        signedUrlCacheRef.current.set(review.id, src);
      }

      const audio = new Audio(src);
      audioRef.current = audio;
      setDuration(review.durationSeconds || 0);
      setCurrentTime(0);

      audio.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      });
      audio.addEventListener("timeupdate", () => {
        setCurrentTime(audio.currentTime);
      });
      audio.addEventListener("ended", () => {
        setPlayingId(null);
        setCurrentTime(0);
      });

      await audio.play();
      setPlayingId(review.id);
    } catch {
      setPlayingId(null);
    } finally {
      setLoadingId(null);
    }
  };

  const handleSeek = (review: AudioReview, ratio: number) => {
    if (playingId !== review.id || !audioRef.current || !duration) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    audioRef.current.currentTime = clamped * duration;
    setCurrentTime(audioRef.current.currentTime);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (count <= 1) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (isRtl) goNext();
      else goPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (isRtl) goPrev();
      else goNext();
    }
  };

  if (count === 0) return null;

  const activeReview = reviews[activeIndex] ?? reviews[0];
  const isPlaying = playingId === activeReview.id;
  const isLoading = loadingId === activeReview.id;
  const totalDuration =
    isPlaying && duration > 0 ? duration : activeReview.durationSeconds;
  const progress =
    isPlaying && totalDuration > 0 ? currentTime / totalDuration : 0;
  const flag = countryCodeToFlag(activeReview.countryCode);

  return (
    <section
      id="opinions"
      aria-labelledby="audio-reviews-title"
      className="scroll-mt-20 border-y border-slate-900/[0.06] bg-[#F8FAFC]"
      onKeyDown={handleKeyDown}
    >
      <div className="mx-auto max-w-6xl px-6 py-20 lg:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Left Column: Editorial Copy & Dynamic Proof */}
          <div className="text-center lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              {t("eyebrow")}
            </p>
            <h2
              id="audio-reviews-title"
              className="mt-3 text-3xl font-semibold leading-[1.12] tracking-[-0.03em] text-[#0F172A] sm:text-4xl lg:text-[42px]"
            >
              {t("title")}
            </h2>
            <p className="mx-auto mt-4 max-w-[44ch] text-[15.5px] leading-[1.65] text-[#475569] sm:text-[16px]">
              {t("description")}
            </p>

            {/* Dynamic Proof Strip */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 border-t border-slate-200/80 pt-6">
              <span className="text-sm font-medium text-[#0F172A] tabular-nums">
                {count === 1
                  ? t("countSingle", { count })
                  : t("countPlural", { count })}
              </span>

              <div className="flex flex-wrap items-center justify-center gap-2">
                {uniquePermits.map((permit) => (
                  <span
                    key={permit}
                    className="inline-flex items-center rounded-full border border-[#0F172A]/[0.08] bg-white px-2.5 py-0.5 text-xs font-medium text-[#475569]"
                  >
                    Permis {permit}
                  </span>
                ))}
              </div>
            </div>

            {/* CTA Row */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B1A33] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#13294E]"
              >
                <span>{t("primaryCta")}</span>
                <ArrowRight className="size-4 flip-in-rtl" aria-hidden="true" />
              </Link>
              <a
                href="#courses"
                className="text-sm font-medium text-[#475569] transition-colors hover:text-[#0F172A]"
              >
                {t("secondaryCta")}
              </a>
            </div>
          </div>

          {/* Right Column: Voice Review Card */}
          <div className="lg:col-span-7">
            <div
              className="relative mx-auto w-full max-w-[520px] lg:ml-auto lg:mr-0"
              style={{
                background:
                  "radial-gradient(circle at center, rgba(37,99,235,0.06), transparent 70%)",
              }}
            >
              <article className="rounded-[24px] border border-[#0F172A]/[0.06] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_rgba(15,23,42,0.06)]">
                {/* Card Header */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-base font-semibold text-[#0F172A]">
                      {activeReview.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#0F172A]">
                        {activeReview.name}
                      </p>
                      <p className="flex items-center gap-1.5 truncate text-[13px] text-[#64748B]">
                        <span>
                          {activeReview.countryCode.toUpperCase()} •{" "}
                          {activeReview.nationality}
                        </span>
                        {flag ? <span aria-hidden="true">{flag}</span> : null}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className="shrink-0 rounded-full border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-medium text-[#1E3A8A]"
                  >
                    Permis {activeReview.permitType}
                  </Badge>
                </div>

                {/* Audio Player Bar */}
                <div className="mt-5 flex items-center gap-3 rounded-full border border-[#0F172A]/[0.08] bg-gradient-to-b from-white to-[#F8FAFC] p-2">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => void handleTogglePlay(activeReview)}
                    aria-label={isPlaying ? t("pauseLabel") : t("playLabel")}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#0B1A33] text-white shadow-sm transition-transform duration-150 hover:scale-[1.03] active:scale-95 disabled:opacity-50"
                  >
                    {isPlaying ? (
                      <Pause className="size-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Play
                        className="size-4 translate-x-0.5 fill-current rtl:-translate-x-0.5"
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  <div
                    className="flex h-8 flex-1 cursor-pointer items-center gap-[3px] px-1"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = (e.clientX - rect.left) / rect.width;
                      handleSeek(activeReview, isRtl ? 1 - ratio : ratio);
                    }}
                  >
                    {WAVEFORM_BARS.map((height, barIdx) => {
                      const barRatio = (barIdx + 1) / WAVEFORM_BARS.length;
                      const isFilled = barRatio <= progress;
                      return (
                        <span
                          key={barIdx}
                          className={cn(
                            "flex-1 rounded-full transition-colors",
                            isFilled ? "bg-[#2563EB]" : "bg-[#CBD5E1]",
                          )}
                          style={{ height: `${height}%` }}
                        />
                      );
                    })}
                  </div>

                  <span className="shrink-0 pr-2 font-mono text-xs font-medium text-[#475569] tabular-nums">
                    {formatDuration(isPlaying ? currentTime : totalDuration)}
                  </span>
                </div>

                {/* Transcription Box */}
                {activeReview.transcript ? (
                  <div className="mt-4 rounded-[18px] border border-[#0F172A]/[0.07] bg-[#FAFBFD] p-4 text-center sm:p-5">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F172A]/[0.08] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
                      <Volume2 className="size-3 text-[#2563EB]" aria-hidden="true" />
                      <span>{t("transcriptLabel")}</span>
                    </span>
                    <p className="mt-3 text-center text-[15px] leading-[1.6] text-[#1E293B]">
                      {activeReview.transcript}
                    </p>
                  </div>
                ) : null}
              </article>

              {/* Minimal Navigation Controls (only when 2+ reviews) */}
              {count > 1 ? (
                <div className="mt-5 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={isRtl ? goNext : goPrev}
                    aria-label={t("prevLabel")}
                    className="flex size-9 items-center justify-center rounded-full border border-[#0F172A]/[0.08] bg-white text-[#475569] shadow-2xs transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    {reviews.map((r, idx) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => goTo(idx)}
                        aria-label={`${idx + 1} / ${count}`}
                        className={cn(
                          "h-1.5 rounded-full transition-all",
                          idx === activeIndex
                            ? "w-5 bg-[#0B1A33]"
                            : "w-1.5 bg-[#CBD5E1] hover:bg-[#94A3B8]",
                        )}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={isRtl ? goPrev : goNext}
                    aria-label={t("nextLabel")}
                    className="flex size-9 items-center justify-center rounded-full border border-[#0F172A]/[0.08] bg-white text-[#475569] shadow-2xs transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
