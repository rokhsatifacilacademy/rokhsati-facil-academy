"use client";

import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { notifyMediaPlay, onOtherMediaPlay } from "@/lib/media-coordinator";
import { cn } from "@/lib/utils";

type IntroVideoProps = {
  src: string;
  poster?: string;
  title?: string;
  ariaLabel: string;
  durationLabel?: string;
};

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function IntroVideo({
  src,
  poster,
  ariaLabel,
  durationLabel = "",
}: IntroVideoProps) {
  const t = useTranslations("Public.introVideo");
  const commonT = useTranslations("Common");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [durationText, setDurationText] = useState(durationLabel);

  // Pause video when another media source starts or when navigating away so
  // audio sources never overlap or keep playing on another screen.
  useEffect(() => {
    const unsubscribe = onOtherMediaPlay("hero-intro-video", () => {
      const video = videoRef.current;
      if (video) {
        video.pause();
        setPlaying(false);
      }
    });

    return () => {
      unsubscribe();
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    };
  }, []);

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      video.pause();
      setPlaying(false);
      return;
    }
    notifyMediaPlay("hero-intro-video");
    video
      .play()
      .then(() => setPlaying(true))
      .catch(() => {
        setError(true);
        setPlaying(false);
      });
  }, [playing]);

  return (
    <div className="relative w-full max-w-3xl aspect-video rounded-2xl overflow-hidden shadow-2xl border border-white/25 bg-[#0A2540]/90">
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        controls
        aria-label={ariaLabel}
        className="size-full object-cover object-top"
        onPlay={() => {
          notifyMediaPlay("hero-intro-video");
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setDurationText(formatDuration(dur));
          }
        }}
        onError={() => setError(true)}
      />

      {error ? (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0A2540]/95 p-6 text-center backdrop-blur-sm">
          <h3 className="text-h3 font-semibold text-white">{t("unavailable")}</h3>
        </div>
      ) : null}

      {/* Top overlay bar when paused/previewing */}
      {!playing && !error ? (
        <div className="pointer-events-none absolute top-0 inset-x-0 z-20 bg-gradient-to-b from-[#0A2540]/90 via-[#0A2540]/60 to-transparent px-4 py-3">
          <p className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white drop-shadow-sm">
            <span aria-hidden="true">►</span>
            <span>{t("overlayTitle")}</span>
          </p>
        </div>
      ) : null}

      {/* Centered play/pause button overlay */}
      {!playing ? (
        <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
          <button
            type="button"
            onClick={toggle}
            aria-label={commonT("play")}
            className={cn(
              "pointer-events-auto w-14 h-14 md:w-16 md:h-16 rounded-full bg-white/95 text-[#0A2540] shadow-xl flex items-center justify-center",
              "transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer",
            )}
          >
            <Play className="size-7 fill-current ml-0.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={toggle}
          aria-label={commonT("pause")}
          className="sr-only"
        >
          <Pause className="size-5" aria-hidden="true" />
        </button>
      )}

      {/* Duration pill in bottom-left corner when paused/previewing */}
      {!playing && !error ? (
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-full bg-[#0A2540]/80 backdrop-blur-sm border border-white/20 px-3 py-1 text-xs font-semibold text-white">
          <span aria-hidden="true">► </span>
          <span>{durationText}</span>
        </div>
      ) : null}
    </div>
  );
}
