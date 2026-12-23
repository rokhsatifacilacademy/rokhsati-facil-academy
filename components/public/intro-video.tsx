"use client";

import { Pause, Play } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type IntroVideoProps = {
  src: string;
  poster?: string;
  title: string;
  ariaLabel: string;
};

export function IntroVideo({ src, poster, title, ariaLabel }: IntroVideoProps) {
  const t = useTranslations("Public.introVideo");
  const commonT = useTranslations("Common");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      video.pause();
      setPlaying(false);
      return;
    }
    video
      .play()
      .then(() => setPlaying(true))
      .catch(() => {
        setError(true);
        setPlaying(false);
      });
  }, [playing]);

  return (
    <section id="intro-video" aria-labelledby="intro-video-title" className="mt-16">
      <div className="mx-auto max-w-[960px]">
        <div className="relative mx-auto aspect-[16/9] w-full max-w-[720px] overflow-hidden rounded-xl border border-border bg-secondary">
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            playsInline
            preload="metadata"
            aria-label={ariaLabel}
            className="size-full object-cover object-center"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => setError(true)}
          />
          {error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/95 p-6 text-center backdrop-blur-sm">
              <h3 className="text-h3 font-semibold text-foreground">{t("unavailable")}</h3>
            </div>
          ) : null}
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? commonT("pause") : commonT("play")}
            className={cn(
              "absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2",
              buttonVariants({ variant: "accent", size: "icon" }),
              "h-14 w-14 shrink-0 transition-transform duration-150 hover:scale-[1.05] active:scale-95 disabled:opacity-50",
            )}
          >
            {playing ? (
              <Pause
                className="size-5 translate-x-0.5 fill-current rtl:-translate-x-0.5"
                aria-hidden="true"
              />
            ) : (
              <Play
                className="size-5 translate-x-0.5 fill-current rtl:-translate-x-0.5"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
        <h3
          id="intro-video-title"
          className="mt-8 text-center text-h2 font-semibold text-foreground"
        >
          {title}
        </h3>
        <p className="mt-4 text-center text-small text-muted-foreground">{t("label")}</p>
      </div>
    </section>
  );
}
