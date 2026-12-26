"use client";

import { Check, Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import type { AudioReview } from "@/lib/data/audio-reviews";
import { notifyMediaPlay, onOtherMediaPlay } from "@/lib/media-coordinator";
import { cn } from "@/lib/utils";

const BAR_COUNT = 28;
const WAVEFORM_HEIGHTS = Array.from({ length: BAR_COUNT }, (_, i) => {
  const wave = Math.abs(Math.sin(i * 0.65) * 0.55 + Math.cos(i * 1.1) * 0.25);
  return Math.max(0.2, Math.min(1, 0.25 + wave));
});

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function HeroAudioReviews({ reviews }: { reviews: AudioReview[] }) {
  const t = useTranslations("Public.hero.reviews");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [progressById, setProgressById] = useState<Record<string, number>>({});
  const [mobileIndex, setMobileIndex] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const swipeStartX = useRef<number | null>(null);

  useEffect(() => {
    const unsubscribe = onOtherMediaPlay("hero-audio-reviews", () => {
      if (audioRef.current) {
        audioRef.current.pause();
        setPlayingId(null);
      }
    });

    return () => {
      unsubscribe();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
    };
  }, []);

  const togglePlay = useCallback(
    (review: AudioReview) => {
      const currentAudio = audioRef.current;

      if (playingId === review.id && currentAudio) {
        currentAudio.pause();
        setPlayingId(null);
        return;
      }

      if (currentAudio) {
        currentAudio.pause();
      }

      const audio = new Audio(review.audioUrl);
      audioRef.current = audio;

      audio.addEventListener("timeupdate", () => {
        if (audio.duration > 0) {
          setProgressById((prev) => ({
            ...prev,
            [review.id]: audio.currentTime / audio.duration,
          }));
        }
      });

      audio.addEventListener("ended", () => {
        setPlayingId(null);
        setProgressById((prev) => ({ ...prev, [review.id]: 0 }));
      });

      audio.addEventListener("error", () => {
        setPlayingId(null);
      });

      notifyMediaPlay("hero-audio-reviews");
      void audio
        .play()
        .then(() => {
          setPlayingId(review.id);
        })
        .catch(() => {
          setPlayingId(null);
        });
    },
    [playingId],
  );

  const selectMobileIndex = useCallback(
    (next: number | ((prev: number) => number)) => {
      if (audioRef.current) {
        audioRef.current.pause();
        setPlayingId(null);
      }
      setMobileIndex(next);
    },
    [],
  );

  if (reviews.length === 0) return null;

  const displayedReviews = reviews.slice(0, 3);
  const total = displayedReviews.length;
  const activeIdx = ((mobileIndex % total) + total) % total;
  const prevIdx = (activeIdx - 1 + total) % total;
  const nextIdx = (activeIdx + 1) % total;

  const renderCard = (review: AudioReview) => {
    const isPlaying = playingId === review.id;
    const progress = progressById[review.id] ?? 0;
    const initial = review.name.trim().charAt(0).toUpperCase() || "E";

    return (
      <article
        key={review.id}
        className="w-full min-w-0 rounded-2xl border border-white/30 bg-white/20 backdrop-blur-md p-4 shadow-lg text-white flex flex-col justify-between gap-4"
      >
        {/* Top row: Avatar + Name & 5 gold stars on left; Verified pill on right */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="size-10 shrink-0 rounded-full bg-white/25 border border-white/40 flex items-center justify-center font-exo font-bold text-sm text-white"
              aria-hidden="true"
            >
              {initial}
            </div>
            <div className="min-w-0">
              <h2 className="font-exo font-semibold text-sm md:text-base text-white truncate">
                {review.name}
              </h2>
              <div className="flex items-center gap-0.5 mt-0.5" aria-hidden="true">
                {Array.from({ length: 5 }, (_, i) => (
                  <span key={i} className="text-[#FFC400] text-xs leading-none">
                    ★
                  </span>
                ))}
              </div>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/20 border border-white/30 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
            <Check className="size-3 stroke-[2.5]" aria-hidden="true" />
            <span>{t("verifiedBadge")}</span>
          </span>
        </div>

        {/* Bottom row: Play button + waveform + duration */}
        <div className="flex items-center gap-3 w-full">
          <button
            type="button"
            onClick={() => togglePlay(review)}
            aria-label={
              isPlaying
                ? t("pauseAriaLabel", { name: review.name })
                : t("playAriaLabel", { name: review.name })
            }
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#0A2540] shadow-sm transition-transform hover:scale-105 active:scale-95 cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="size-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="size-4 fill-current translate-x-[1px]" aria-hidden="true" />
            )}
          </button>

          {/* Waveform */}
          <div className="flex-1 flex items-center gap-[2px] min-w-0 h-7" aria-hidden="true">
            {WAVEFORM_HEIGHTS.map((h, idx) => {
              const barProgress = idx / BAR_COUNT;
              const isFilled = barProgress <= progress;
              return (
                <span
                  key={idx}
                  className={cn(
                    "flex-1 rounded-full transition-colors duration-150",
                    isFilled ? "bg-[#FFC400]" : "bg-white/60",
                  )}
                  style={{ height: `${Math.round(h * 100)}%` }}
                />
              );
            })}
          </div>

          <span className="shrink-0 text-xs font-medium tabular-nums text-white/90">
            {formatTime(review.durationSeconds)}
          </span>
        </div>
      </article>
    );
  };

  return (
    <div id="reviews" className="w-full flex flex-col items-center">
      {/* Heading */}
      <h1 className="font-exo text-3xl md:text-4xl font-bold text-white drop-shadow-sm text-center">
        {t("heading")}
      </h1>

      {/* Sub-line: 5 gold stars + rating */}
      <div className="mt-2 flex items-center justify-center gap-2 text-sm md:text-base text-white/90">
        <div className="flex items-center gap-0.5" aria-label={t("starsAriaLabel")} role="img">
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className="text-[#FFC400] text-base leading-none" aria-hidden="true">
              ★
            </span>
          ))}
        </div>
        <span>{t("ratingSummary")}</span>
      </div>

      {/* Mobile: 3D depth-layered carousel (active card in front, prev/next behind on left & right) */}
      <div
        className="mt-6 relative w-full max-w-md mx-auto md:hidden touch-pan-y select-none"
        onPointerDown={(e) => {
          swipeStartX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (swipeStartX.current === null) return;
          const diff = e.clientX - swipeStartX.current;
          swipeStartX.current = null;
          if (Math.abs(diff) > 35) {
            selectMobileIndex((prev) => (diff < 0 ? prev + 1 : prev - 1));
          }
        }}
        onPointerCancel={() => {
          swipeStartX.current = null;
        }}
      >
        <div className="relative h-[136px] flex items-center justify-center px-6 py-2">
          {displayedReviews.map((review, idx) => {
            const isCenter = idx === activeIdx;
            const isPrev = idx === prevIdx;
            const isNext = idx === nextIdx;

            let positionClass = "z-0 opacity-0 scale-75 pointer-events-none";
            if (isCenter) {
              positionClass =
                "z-20 translate-x-0 scale-100 opacity-100 shadow-2xl";
            } else if (isPrev && total > 1) {
              positionClass =
                "z-10 -translate-x-[18%] scale-[0.85] opacity-45 blur-[0.5px] cursor-pointer";
            } else if (isNext && total > 1) {
              positionClass =
                "z-10 translate-x-[18%] scale-[0.85] opacity-45 blur-[0.5px] cursor-pointer";
            }

            return (
              <div
                key={review.id}
                onClick={!isCenter ? () => selectMobileIndex(idx) : undefined}
                aria-hidden={!isCenter}
                className={cn(
                  "absolute w-[84%] max-w-[320px] transition-all duration-500 ease-out",
                  positionClass,
                )}
              >
                <div className={!isCenter ? "pointer-events-none" : undefined}>
                  {renderCard(review)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Minimal pagination dots */}
        {total > 1 ? (
          <div className="mt-3 flex items-center justify-center gap-1.5" role="tablist" aria-label={t("carouselAriaLabel")}>
            {displayedReviews.map((review, idx) => (
              <button
                key={review.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIdx}
                aria-label={t("tabAriaLabel", { index: idx + 1, total })}
                onClick={() => selectMobileIndex(idx)}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-200 cursor-pointer",
                  idx === activeIdx ? "w-5 bg-[#FFC400]" : "w-1.5 bg-white/45",
                )}
              />
            ))}
          </div>
        ) : null}
      </div>

      {/* Desktop: 3-column responsive grid */}
      <div className="mt-6 hidden md:grid md:grid-cols-3 gap-5 w-full">
        {displayedReviews.map((review) => renderCard(review))}
      </div>
    </div>
  );
}
