"use client";

import {
  Captions,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { AudioReview } from "@/lib/data/audio-reviews";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatTime(seconds: number): string {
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

const BAR_COUNT = 36;
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
const FALLBACK_PEAKS = Array.from({ length: BAR_COUNT }, (_, i) =>
  Math.max(0.22, Math.min(0.85, 0.42 + Math.sin(i * 0.55) * 0.28)),
);

/**
 * Decode real waveform amplitudes from the audio file via the Web Audio API.
 * Falls back to a gentle static shape when decoding is unavailable.
 */
async function computePeaks(arrayBuffer: ArrayBuffer, barCount = BAR_COUNT): Promise<number[]> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return FALLBACK_PEAKS;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const channelData = decoded.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
    const peaks: number[] = [];
    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(start + blockSize, channelData.length);
      let sum = 0;
      for (let j = start; j < end; j++) {
        sum += Math.abs(channelData[j] ?? 0);
      }
      peaks.push(sum / (end - start));
    }
    const maxPeak = Math.max(...peaks, 0.01);
    return peaks.map((p) => Math.max(0.14, Math.min(1, p / maxPeak)));
  } catch {
    return FALLBACK_PEAKS;
  } finally {
    void ctx.close();
  }
}

/* ------------------------------------------------------------------ */
/* Review card header                                                 */
/* ------------------------------------------------------------------ */

function VerifiedBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FFC400]/40 bg-[#FFF8E1] px-2.5 py-0.5 font-exo text-[10px] font-semibold tracking-wide text-[#7C5B00] uppercase">
      <Check className="size-3 stroke-[2.5]" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function StarRating({ rating = 5 }: { rating?: number }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`} role="img">
      {Array.from({ length: 5 }, (_, i) => (
        <span
          key={i}
          className={cn("text-[12px] leading-none", i < rating ? "text-[#FFC400]" : "text-[#E5E5EA]")}
          aria-hidden="true"
        >
          ★
        </span>
      ))}
    </div>
  );
}

function CardHeader({
  review,
  initial,
  flag,
  isCenter,
}: {
  review: AudioReview;
  initial: string;
  flag: string;
  isCenter: boolean;
}) {
  const t = useTranslations("Public.audioReviews");
  const metaParts = [review.nationality, `${t("permitLabel")} ${review.permitType}`].filter(Boolean);

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={cn(
            "flex shrink-0 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] font-exo font-semibold text-[#1D1D1F]",
            isCenter ? "size-12 text-lg" : "size-10 text-base",
          )}
          aria-hidden="true"
        >
          {initial}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <StarRating rating={5} />
          </div>
          <h3
            className={cn(
              "mt-1 truncate font-exo leading-snug font-semibold tracking-tight text-[#1D1D1F]",
              isCenter ? "text-[16px]" : "text-[14px]",
            )}
          >
            {review.name}
          </h3>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-[#6E6E73]">
            {flag ? (
              <span className="text-xs leading-none select-none" aria-hidden="true">
                {flag}
              </span>
            ) : null}
            <span className="truncate">{metaParts.join(" · ")}</span>
          </p>
        </div>
      </div>
      <VerifiedBadge label={t("verifiedLabel")} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Audio waveform                                                     */
/* ------------------------------------------------------------------ */

function Waveform({
  bars,
  progress,
  isRtl,
  onSeek,
  disabled,
  step = 0.05,
}: {
  bars: number[];
  progress: number;
  isRtl: boolean;
  onSeek: (ratio: number) => void;
  disabled?: boolean;
  step?: number;
}) {
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSeek(Math.max(0, progress - step));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onSeek(Math.min(1, progress + step));
    } else if (e.key === "Home") {
      e.preventDefault();
      onSeek(0);
    } else if (e.key === "End") {
      e.preventDefault();
      onSeek(1);
    }
  };

  return (
    <div
      role="slider"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      aria-label="Playback progress"
      tabIndex={0}
      className={cn(
        "relative flex h-8 flex-1 touch-none items-center gap-[2px] px-1 select-none focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-[#FFC400] focus-visible:ring-offset-1 focus-visible:outline-none",
        disabled ? "cursor-default opacity-60" : "cursor-pointer",
      )}
      onPointerDown={(e) => {
        if (disabled) return;
        const rect = e.currentTarget.getBoundingClientRect();
        let ratio = (e.clientX - rect.left) / rect.width;
        if (isRtl) ratio = 1 - ratio;
        onSeek(Math.max(0, Math.min(1, ratio)));
      }}
      onKeyDown={onKeyDown}
    >
      {bars.map((amp, idx) => {
        const barRatio = (idx + 1) / bars.length;
        const isPlayed = barRatio <= progress;
        return (
          <span
            key={idx}
            className={cn(
              "flex-1 rounded-full transition-colors duration-100 motion-reduce:transition-none",
              isPlayed ? "bg-[#FFC400]" : "bg-[#D2D2D7]",
            )}
            style={{ height: `${Math.round(amp * 100)}%` }}
            aria-hidden="true"
          />
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Playback speed & volume controls                                   */
/* ------------------------------------------------------------------ */

function SpeedControl({
  rate,
  onChange,
  open,
  setOpen,
  ariaLabel,
}: {
  rate: number;
  onChange: (rate: number) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  ariaLabel: string;
}) {
  const label = rate % 1 === 0 ? `${rate.toFixed(1)}x` : `${rate}x`;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={ariaLabel}
        className="flex h-7 items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-2.5 font-montserrat text-[11px] font-semibold text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] focus-visible:ring-2 focus-visible:ring-[#FFC400] focus-visible:outline-none"
      >
        <span className="tabular-nums">{label}</span>
        <ChevronDown className="size-3 text-[#6E6E73]" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 z-30 mb-1.5 w-20 rounded-xl border border-[#E5E5EA] bg-white p-1 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.12)]"
        >
          {SPEED_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              role="menuitem"
              onClick={() => {
                onChange(option);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs tabular-nums transition-colors",
                option === rate
                  ? "bg-[#FFF8E1] font-semibold text-[#7C5B00]"
                  : "text-[#1D1D1F] hover:bg-[#F5F5F7]",
              )}
            >
              <span>{option % 1 === 0 ? `${option.toFixed(1)}x` : `${option}x`}</span>
              {option === rate && <Check className="size-3 text-[#FFC400]" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function VolumeControl({
  volume,
  muted,
  onChange,
  onToggleMute,
  open,
  setOpen,
}: {
  volume: number;
  muted: boolean;
  onChange: (v: number) => void;
  onToggleMute: () => void;
  open: boolean;
  setOpen: (v: boolean) => void;
}) {
  const isMuted = muted || volume === 0;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={isMuted ? "Unmute audio" : "Adjust volume"}
        className="flex size-7 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] focus-visible:ring-2 focus-visible:ring-[#FFC400] focus-visible:outline-none"
      >
        {isMuted ? (
          <VolumeX className="size-3.5 text-[#6E6E73]" aria-hidden="true" />
        ) : (
          <Volume2 className="size-3.5" aria-hidden="true" />
        )}
      </button>
      {open && (
        <div className="absolute right-0 bottom-full z-30 mb-1.5 flex w-36 items-center gap-2 rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.12)]">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? "Unmute" : "Mute"}
            className="text-[#6E6E73] transition-colors hover:text-[#1D1D1F]"
          >
            {isMuted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : volume}
            onChange={(e) => onChange(parseFloat(e.target.value))}
            aria-label="Volume level"
            className="h-1.5 w-full cursor-pointer accent-[#FFC400]"
          />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Transcript section                                                 */
/* ------------------------------------------------------------------ */

function TranscriptBox({
  review,
  audioUrl,
  downloadAudio,
}: {
  review: AudioReview;
  audioUrl: string;
  downloadAudio: (review: AudioReview) => void;
}) {
  const t = useTranslations("Public.audioReviews");

  return (
    <div className="mt-4 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]/80 p-3.5 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-md border border-[#E5E5EA] bg-white px-1.5 py-0.5 font-exo text-[10px] font-semibold text-[#1D1D1F]">
            <Captions className="size-3 text-[#6E6E73]" aria-hidden="true" />
            <span>CC</span>
          </span>
          <span className="font-exo text-[11px] font-semibold tracking-wider text-[#6E6E73] uppercase">
            {t("transcriptLabel")}
          </span>
        </div>
        {audioUrl && (
          <button
            type="button"
            onClick={() => void downloadAudio(review)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-1 font-montserrat text-[11px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#E5E5EA]/60 focus-visible:ring-2 focus-visible:ring-[#FFC400] focus-visible:outline-none"
          >
            <Download className="size-3 text-[#6E6E73]" aria-hidden="true" />
            <span>{t("downloadLabel")}</span>
          </button>
        )}
      </div>
      <p className="font-montserrat text-[13px] leading-relaxed text-[#424245]">
        {review.transcript}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Per-review card                                                    */
/* ------------------------------------------------------------------ */

function ReviewCard({
  review,
  isCenter,
  isPlaying,
  isLoading,
  currentTime,
  duration,
  progress,
  bars,
  playbackRate,
  volume,
  handleTogglePlay,
  handleSeek,
  setPlaybackRate,
  setVolume,
  setMuted,
  muted,
  speedOpen,
  setSpeedOpen,
  volumeOpen,
  setVolumeOpen,
  downloadAudio,
  isRtl,
}: {
  review: AudioReview;
  isCenter: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  progress: number;
  bars: number[];
  playbackRate: number;
  volume: number;
  handleTogglePlay: (review: AudioReview) => void;
  handleSeek: (review: AudioReview, ratio: number) => void;
  setPlaybackRate: (rate: number) => void;
  setVolume: (v: number) => void;
  setMuted: (muted: boolean) => void;
  muted: boolean;
  speedOpen: boolean;
  setSpeedOpen: (v: boolean) => void;
  volumeOpen: boolean;
  setVolumeOpen: (v: boolean) => void;
  downloadAudio: (review: AudioReview) => void;
  isRtl: boolean;
}) {
  const t = useTranslations("Public.audioReviews");
  const flag = countryCodeToFlag(review.countryCode);
  const initial = review.name.trim().charAt(0).toUpperCase();
  const audioUrl = review.audioUrl;

  return (
    <article
      className={cn(
        "relative mx-auto w-full rounded-[28px] border bg-white p-5 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:p-6",
        isCenter
          ? "border-[#E5E5EA] opacity-100 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.08)] hover:-translate-y-0.5 hover:shadow-[0_24px_48px_-16px_rgba(0,0,0,0.12)]"
          : "border-[#E5E5EA]/80 opacity-60 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.04)] hover:opacity-80",
      )}
    >
      <CardHeader review={review} initial={initial} flag={flag} isCenter={isCenter} />

      {isCenter ? (
        <section className="mt-5">
          {/* Audio player container */}
          <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label={isPlaying ? t("pauseLabel") : t("playLabel")}
                onClick={() => void handleTogglePlay(review)}
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#FFC400] text-[#1D1D1F] transition-colors hover:bg-[#F5B800] focus-visible:ring-2 focus-visible:ring-[#FFC400] focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
              >
                {isLoading ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : isPlaying ? (
                  <Pause className="size-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play
                    className="size-4 translate-x-0.5 fill-current rtl:-translate-x-0.5"
                    aria-hidden="true"
                  />
                )}
              </button>

              <Waveform
                bars={bars}
                progress={progress}
                isRtl={isRtl}
                onSeek={(ratio) => void handleSeek(review, ratio)}
                disabled={isLoading || !duration}
              />
            </div>

            {/* Time + Speed + Volume row */}
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E5E5EA]/80 pt-2.5">
              <div className="flex items-center gap-1 font-montserrat text-[11px] font-medium text-[#6E6E73] tabular-nums">
                <span className="font-semibold text-[#1D1D1F]">
                  {formatTime(isPlaying ? currentTime : 0)}
                </span>
                <span>/</span>
                <span>{formatTime(duration)}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <SpeedControl
                  rate={playbackRate}
                  onChange={(rate) => {
                    setPlaybackRate(rate);
                    setSpeedOpen(false);
                  }}
                  open={speedOpen}
                  setOpen={(v) => {
                    setSpeedOpen(v);
                    if (v) setVolumeOpen(false);
                  }}
                  ariaLabel={t("speedLabel")}
                />
                <VolumeControl
                  volume={volume}
                  muted={muted}
                  onChange={(v) => {
                    setVolume(v);
                    setMuted(v === 0);
                  }}
                  onToggleMute={() => setMuted(!muted)}
                  open={volumeOpen}
                  setOpen={(v) => {
                    setVolumeOpen(v);
                    if (v) setSpeedOpen(false);
                  }}
                />
              </div>
            </div>
          </div>

          {review.transcript && (
            <TranscriptBox review={review} audioUrl={audioUrl} downloadAudio={downloadAudio} />
          )}
        </section>
      ) : (
        <div className="mt-5 flex items-center justify-between rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]/70 px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => void handleTogglePlay(review)}
            aria-label={isPlaying ? t("pauseLabel") : t("playLabel")}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#FFC400] text-[#1D1D1F] transition-colors hover:bg-[#F5B800] focus-visible:ring-2 focus-visible:ring-[#FFC400] focus-visible:outline-none"
          >
            {isPlaying ? (
              <Pause className="size-3.5 fill-current" aria-hidden="true" />
            ) : (
              <Play
                className="size-3.5 translate-x-0.5 fill-current rtl:-translate-x-0.5"
                aria-hidden="true"
              />
            )}
          </button>
          <span className="font-montserrat text-xs font-medium text-[#6E6E73] tabular-nums">
            {formatTime(duration)}
          </span>
        </div>
      )}
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Navigation & Pagination                                            */
/* ------------------------------------------------------------------ */

function NavButton({
  dir,
  onClick,
  ariaLabel,
  icon,
}: {
  dir: "prev" | "next";
  onClick: () => void;
  ariaLabel: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#1D1D1F] shadow-[0_2px_8px_-2px_rgba(0,0,0,0.06)] transition-all duration-200 hover:scale-105 hover:bg-[#F5F5F7] focus-visible:ring-2 focus-visible:ring-[#FFC400] focus-visible:ring-offset-2 focus-visible:outline-none active:scale-95 active:bg-[#E5E5EA] motion-reduce:transition-none",
        "sm:absolute sm:top-1/2 sm:z-30 sm:-translate-y-1/2",
        dir === "prev" ? "sm:left-2 lg:left-4" : "sm:right-2 lg:right-4",
      )}
    >
      {icon}
    </button>
  );
}

function PaginationDots({
  count,
  active,
  onClick,
}: {
  count: number;
  active: number;
  onClick: (idx: number) => void;
}) {
  return (
    <div className="flex items-center justify-center gap-2">
      {Array.from({ length: count }, (_, idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => onClick(idx)}
          aria-label={`${idx + 1} / ${count}`}
          aria-current={idx === active ? "true" : undefined}
          className={cn(
            "h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-[#FFC400] focus-visible:outline-none",
            idx === active ? "w-6 bg-[#FFC400]" : "w-1.5 bg-[#D2D2D7] hover:bg-[#86868B]",
          )}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main carousel                                                      */
/* ------------------------------------------------------------------ */

export function AudioReviewCarouselClient({ reviews }: { reviews: AudioReview[] }) {
  const locale = useLocale();
  const t = useTranslations("Public.audioReviews");
  const isRtl = locale === "ar";

  const [activeIndex, setActiveIndex] = useState(0);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [activePeaks, setActivePeaks] = useState<number[] | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const signedUrlCacheRef = useRef<Map<string, string>>(new Map());
  const peaksRef = useRef<Map<string, number[]>>(new Map());
  const decodingRef = useRef<Map<string, Promise<void>>>(new Map());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const count = reviews.length;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setInView(true);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth < 640);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Cleanup audio on unmount.
  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // When playback rate or volume changes, apply to the live audio element.
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = playbackRate;
      audio.volume = muted ? 0 : volume;
    }
  }, [playbackRate, volume, muted]);

  const visibleCards = useMemo(() => {
    if (count === 0) return [];
    const offsets = count === 1 || isMobile ? [0] : count === 2 ? [0, 1] : [-1, 0, 1];
    return offsets.map((offset) => {
      const idx = (((activeIndex + offset) % count) + count) % count;
      return { review: reviews[idx], offset };
    });
  }, [reviews, activeIndex, count, isMobile]);

  const stopAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audioRef.current = null;
    }
    setPlayingId(null);
    setLoadingId(null);
    setCurrentTime(0);
    setActivePeaks(null);
  }, []);

  const goTo = useCallback(
    (index: number) => {
      if (count === 0) return;
      stopAudio();
      setSpeedOpen(false);
      setVolumeOpen(false);
      const next = ((index % count) + count) % count;
      setActiveIndex(next);
    },
    [count, stopAudio],
  );

  const goPrev = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo]);
  const goNext = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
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
    },
    [count, isRtl, goPrev, goNext],
  );

  // Close speed/volume dropdowns when clicking outside.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const container = containerRef.current;
      if (!container || container.contains(e.target as Node)) return;
      setSpeedOpen(false);
      setVolumeOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const handleSwipeStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    setTouchStartX(e.clientX);
  }, []);

  const handleSwipeEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isMobile || touchStartX === null) return;
      const dx = e.clientX - touchStartX;
      setTouchStartX(null);
      if (Math.abs(dx) < 40) return;
      const goForward = isRtl ? dx > 0 : dx < 0;
      if (goForward) goNext();
      else goPrev();
    },
    [isMobile, touchStartX, isRtl, goNext, goPrev],
  );

  const fetchSignedUrl = useCallback(async (reviewId: string): Promise<string | undefined> => {
    const cached = signedUrlCacheRef.current.get(reviewId);
    if (cached) return cached;
    try {
      const res = await fetch(`/api/audio-reviews/${reviewId}/play`);
      if (!res.ok) return undefined;
      const payload = (await res.json()) as {
        signedUrl?: string;
        data?: { signedUrl?: string };
      };
      const src = payload.signedUrl ?? payload.data?.signedUrl;
      if (!src) return undefined;
      signedUrlCacheRef.current.set(reviewId, src);
      return src;
    } catch {
      return undefined;
    }
  }, []);

  const ensurePeaks = useCallback(
    async (review: AudioReview): Promise<void> => {
      if (peaksRef.current.has(review.id)) {
        setActivePeaks(peaksRef.current.get(review.id) ?? null);
        return;
      }
      const inFlight = decodingRef.current.get(review.id);
      if (inFlight) {
        await inFlight;
        setActivePeaks(peaksRef.current.get(review.id) ?? null);
        return;
      }
      const task = (async () => {
        try {
          const src = await fetchSignedUrl(review.id);
          if (!src) {
            peaksRef.current.set(review.id, FALLBACK_PEAKS);
            setActivePeaks(FALLBACK_PEAKS);
            return;
          }
          const res = await fetch(src);
          if (!res.ok) {
            peaksRef.current.set(review.id, FALLBACK_PEAKS);
            setActivePeaks(FALLBACK_PEAKS);
            return;
          }
          const ab = await res.arrayBuffer();
          const peaks = await computePeaks(ab);
          peaksRef.current.set(review.id, peaks);
          setActivePeaks(peaks);
        } catch {
          peaksRef.current.set(review.id, FALLBACK_PEAKS);
          setActivePeaks(FALLBACK_PEAKS);
        }
      })();
      decodingRef.current.set(review.id, task);
      await task;
      decodingRef.current.delete(review.id);
    },
    [fetchSignedUrl],
  );

  // Decode/display waveform for the newly active review (no playback).
  useEffect(() => {
    const review = reviews[activeIndex];
    if (!review) return;
    void ensurePeaks(review);
  }, [activeIndex, reviews, ensurePeaks]);

  const handleTogglePlay = async (review: AudioReview) => {
    if (playingId === review.id && audioRef.current) {
      audioRef.current.pause();
      setPlayingId(null);
      return;
    }

    stopAudio();
    const idx = reviews.findIndex((r) => r.id === review.id);
    if (idx !== -1) setActiveIndex(idx);

    setLoadingId(review.id);
    setPlayingId(review.id);
    setCurrentTime(0);
    setDuration(review.durationSeconds || 0);
    setActivePeaks(null);

    try {
      let src = signedUrlCacheRef.current.get(review.id);
      if (!src) {
        src = await fetchSignedUrl(review.id);
        if (!src) throw new Error("No signed URL");
        signedUrlCacheRef.current.set(review.id, src);
      }

      if (!peaksRef.current.has(review.id)) {
        try {
          const res = await fetch(src);
          const ab = await res.arrayBuffer();
          const peaks = await computePeaks(ab);
          peaksRef.current.set(review.id, peaks);
          setActivePeaks(peaks);
        } catch {
          peaksRef.current.set(review.id, FALLBACK_PEAKS);
          setActivePeaks(FALLBACK_PEAKS);
        }
      } else {
        setActivePeaks(peaksRef.current.get(review.id) ?? null);
      }

      const audio = new Audio(src);
      audioRef.current = audio;
      audio.playbackRate = playbackRate;
      audio.volume = muted ? 0 : volume;
      audio.preload = "metadata";

      const onLoadedMetadata = () => {
        if (audioRef.current !== audio) return;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      };
      const onTimeUpdate = () => {
        if (audioRef.current !== audio) return;
        setCurrentTime(audio.currentTime);
      };
      const onEnded = () => {
        if (audioRef.current !== audio) return;
        setPlayingId(null);
        setCurrentTime(0);
        setActivePeaks(null);
        if (count > 1) {
          goNext();
        }
      };

      audio.addEventListener("loadedmetadata", onLoadedMetadata);
      audio.addEventListener("timeupdate", onTimeUpdate);
      audio.addEventListener("ended", onEnded);

      await audio.play();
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

  const downloadAudio = useCallback(
    async (review: AudioReview) => {
      let src = signedUrlCacheRef.current.get(review.id);
      if (!src) {
        src = await fetchSignedUrl(review.id);
        if (!src) return;
        signedUrlCacheRef.current.set(review.id, src);
      }
      void fetch(src)
        .then((res) => res.blob())
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${review.name.replace(/\s+/g, "_")}.mp3`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        })
        .catch(() => undefined);
    },
    [fetchSignedUrl],
  );

  type CardLayoutEntry = {
    left: string;
    scale: number;
    zIndex: number;
    width: string;
  } | null;

  const cardLayout = useMemo<Record<string, CardLayoutEntry>>(() => {
    if (isMobile) {
      return {
        "-1": null,
        "0": { left: "50%", scale: 1, zIndex: 20, width: "w-full max-w-[420px] px-1" },
        "1": null,
      };
    }
    return {
      "-1": { left: "18%", scale: 0.86, zIndex: 10, width: "w-full max-w-[320px] lg:max-w-[340px]" },
      "0": { left: "50%", scale: 1, zIndex: 20, width: "w-full max-w-[460px] lg:max-w-[500px]" },
      "1": { left: "82%", scale: 0.86, zIndex: 10, width: "w-full max-w-[320px] lg:max-w-[340px]" },
    };
  }, [isMobile]);

  if (count === 0) return null;

  return (
    <section
      ref={sectionRef}
      id="opinions"
      aria-labelledby="audio-reviews-title"
      className="scroll-mt-24 overflow-x-clip bg-[#F5F5F7] py-12 sm:py-16"
      onKeyDown={handleKeyDown}
    >
      <div className="container-page">
        <div className="mb-8 text-center sm:mb-10">
          <span
            className={cn(
              "inline-flex items-center rounded-full border border-[#FFC400]/30 bg-[#FFF8E1] px-3 py-1 font-exo text-[11px] font-semibold tracking-wider text-[#7C5B00] uppercase transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              inView ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
            )}
          >
            {t("eyebrow")}
          </span>
          <h2
            id="audio-reviews-title"
            className={cn(
              "mt-4 font-exo text-[32px] leading-[1.08] font-bold tracking-tight text-[#1D1D1F] transition-all delay-100 duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:text-[42px]",
              inView ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0",
            )}
          >
            {t("title")}
          </h2>
        </div>

        <div
          className={cn(
            "relative mx-auto w-full max-w-6xl transition-all delay-200 duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            inView ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
          )}
        >
          {/* Desktop & Tablet floating nav buttons */}
          {count > 1 && !isMobile ? (
            <>
              <NavButton
                dir="prev"
                onClick={isRtl ? goNext : goPrev}
                ariaLabel={t("prevLabel")}
                icon={
                  isRtl ? (
                    <ChevronRight className="size-4" aria-hidden="true" />
                  ) : (
                    <ChevronLeft className="flip-in-rtl size-4" aria-hidden="true" />
                  )
                }
              />
              <NavButton
                dir="next"
                onClick={isRtl ? goPrev : goNext}
                ariaLabel={t("nextLabel")}
                icon={
                  isRtl ? (
                    <ChevronLeft className="flip-in-rtl size-4" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="size-4" aria-hidden="true" />
                  )
                }
              />
            </>
          ) : null}

          {/* Cards stack */}
          <div
            ref={containerRef}
            className="relative flex min-h-[340px] items-center justify-center sm:min-h-[380px]"
            onPointerDown={handleSwipeStart}
            onPointerUp={handleSwipeEnd}
          >
            {visibleCards.map(({ review, offset }) => {
              const key = String(offset);
              const layout = cardLayout[key];
              if (!layout) return null;
              const cardIsPlaying = playingId === review.id;
              const cardIsLoading = loadingId === review.id;
              const cardDuration =
                cardIsPlaying && duration > 0 ? duration : review.durationSeconds || 0;
              const cardProgress =
                cardIsPlaying && cardDuration > 0 ? currentTime / cardDuration : 0;
              const cardBars = activePeaks && playingId === review.id ? activePeaks : null;
              const transform = `translateX(-50%) scale(${layout.scale})`;

              return (
                <div
                  key={review.id}
                  className={cn(
                    "absolute top-1/2 -translate-y-1/2 transition-[left,transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                    layout.width,
                  )}
                  style={{
                    left: layout.left,
                    transform,
                    zIndex: layout.zIndex,
                  }}
                >
                  <ReviewCard
                    review={review}
                    isCenter={offset === 0}
                    isPlaying={cardIsPlaying}
                    isLoading={cardIsLoading}
                    currentTime={currentTime}
                    duration={cardDuration}
                    progress={cardProgress}
                    bars={cardBars ?? FALLBACK_PEAKS}
                    playbackRate={playbackRate}
                    volume={volume}
                    handleTogglePlay={handleTogglePlay}
                    handleSeek={handleSeek}
                    setPlaybackRate={setPlaybackRate}
                    setVolume={setVolume}
                    setMuted={setMuted}
                    muted={muted}
                    speedOpen={speedOpen}
                    setSpeedOpen={setSpeedOpen}
                    volumeOpen={volumeOpen}
                    setVolumeOpen={setVolumeOpen}
                    downloadAudio={downloadAudio}
                    isRtl={isRtl}
                  />
                </div>
              );
            })}
          </div>

          {/* Mobile nav + pagination row */}
          {count > 1 ? (
            <div className="mt-6 flex items-center justify-center gap-4">
              {isMobile && (
                <NavButton
                  dir="prev"
                  onClick={isRtl ? goNext : goPrev}
                  ariaLabel={t("prevLabel")}
                  icon={
                    isRtl ? (
                      <ChevronRight className="size-4" aria-hidden="true" />
                    ) : (
                      <ChevronLeft className="flip-in-rtl size-4" aria-hidden="true" />
                    )
                  }
                />
              )}
              <PaginationDots count={count} active={activeIndex} onClick={goTo} />
              {isMobile && (
                <NavButton
                  dir="next"
                  onClick={isRtl ? goPrev : goNext}
                  ariaLabel={t("nextLabel")}
                  icon={
                    isRtl ? (
                      <ChevronLeft className="flip-in-rtl size-4" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="size-4" aria-hidden="true" />
                    )
                  }
                />
              )}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
