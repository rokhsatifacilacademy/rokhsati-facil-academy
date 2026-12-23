"use client";

import { ChevronDown, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

const FALLBACK_BARS = [
  0.28, 0.52, 0.38, 0.78, 0.45, 0.92, 0.35, 0.68, 0.82, 0.42, 0.62, 0.88,
  0.54, 0.36, 0.74, 0.48, 0.86, 0.32, 0.64, 0.46, 0.76, 0.4, 0.7, 0.52,
  0.84, 0.38, 0.6, 0.72, 0.44, 0.58, 0.8, 0.34, 0.66, 0.5, 0.74, 0.42,
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export interface AudioWaveformPlayerProps {
  audioUrl: string | null;
  initialDuration?: number | null;
  seekToSeconds?: number | null;
  onSeekConsumed?: () => void;
}

export function AudioWaveformPlayer({
  audioUrl,
  initialDuration = 0,
  seekToSeconds,
  onSeekConsumed,
}: AudioWaveformPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialDuration ?? 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [bars, setBars] = useState<number[]>(FALLBACK_BARS);
  const [isDragging, setIsDragging] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waveformRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialDuration && initialDuration > 0 && duration === 0) {
      setDuration(initialDuration);
    }
  }, [initialDuration, duration]);

  // Decode real waveform amplitudes via Web Audio API
  useEffect(() => {
    if (!audioUrl) return;
    let cancelled = false;

    async function computePeaks() {
      try {
        const response = await fetch(audioUrl!);
        if (!response.ok) return;
        const arrayBuffer = await response.arrayBuffer();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(arrayBuffer);
        if (cancelled) {
          void ctx.close();
          return;
        }

        const channelData = decoded.getChannelData(0);
        const barCount = 36;
        const blockSize = Math.floor(channelData.length / barCount);
        const peaks: number[] = [];

        for (let i = 0; i < barCount; i++) {
          const start = i * blockSize;
          let sum = 0;
          for (let j = 0; j < blockSize; j++) {
            sum += Math.abs(channelData[start + j] ?? 0);
          }
          peaks.push(sum / Math.max(1, blockSize));
        }

        const maxPeak = Math.max(...peaks, 0.01);
        const normalized = peaks.map((p) => Math.max(0.18, Math.min(1, p / maxPeak)));
        if (!cancelled) {
          setBars(normalized);
        }
        void ctx.close();
      } catch {
        // Keep fallback waveform bars if CORS or decoding fails
      }
    }

    void computePeaks();
    return () => {
      cancelled = true;
    };
  }, [audioUrl]);

  // Manage HTMLAudioElement
  useEffect(() => {
    if (!audioUrl) return;
    const audio = new Audio(audioUrl);
    audio.preload = "metadata";
    audio.playbackRate = playbackRate;
    audioRef.current = audio;

    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audioRef.current = null;
    };
  }, [audioUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // External seek (e.g. clicking ▶ 0:00 - 0:23 in TranscriptPanel)
  useEffect(() => {
    if (seekToSeconds === null || seekToSeconds === undefined || !audioRef.current) return;
    audioRef.current.currentTime = seekToSeconds;
    setCurrentTime(seekToSeconds);
    void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => undefined);
    onSeekConsumed?.();
  }, [seekToSeconds, onSeekConsumed]);

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  }, [isPlaying]);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const el = waveformRef.current;
      const audio = audioRef.current;
      if (!el || !audio || !duration) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const nextTime = ratio * duration;
      audio.currentTime = nextTime;
      setCurrentTime(nextTime);
    },
    [duration],
  );

  useEffect(() => {
    if (!isDragging) return;
    const onPointerMove = (e: PointerEvent) => seekFromClientX(e.clientX);
    const onPointerUp = () => setIsDragging(false);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [isDragging, seekFromClientX]);

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div
      className="relative flex items-center gap-3 rounded-full border border-[#0F172A]/[0.08] bg-gradient-to-b from-white to-[#F8FAFC] p-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      onKeyDown={(e) => {
        if (e.code === "Space") {
          e.preventDefault();
          void togglePlay();
        }
      }}
    >
      {/* Play / Pause Button */}
      <button
        type="button"
        onClick={() => void togglePlay()}
        disabled={!audioUrl}
        aria-label={isPlaying ? "Mettre en pause" : "Lire le message vocal"}
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#0B1A33] text-white shadow-sm transition-transform duration-150 hover:scale-[1.03] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:opacity-50"
      >
        {isPlaying ? (
          <Pause className="size-4 fill-current" aria-hidden="true" />
        ) : (
          <Play className="size-4 translate-x-0.5 fill-current" aria-hidden="true" />
        )}
      </button>

      {/* Interactive Waveform */}
      <div
        ref={waveformRef}
        role="slider"
        tabIndex={0}
        aria-label="Progression de la lecture"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        onPointerDown={(e) => {
          setIsDragging(true);
          seekFromClientX(e.clientX);
        }}
        className="relative flex h-9 flex-1 cursor-pointer touch-none items-center gap-[3px] px-1 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
      >
        {bars.map((amp, idx) => {
          const barRatio = (idx + 1) / bars.length;
          const isPlayed = barRatio <= progress;
          return (
            <span
              key={idx}
              className={`flex-1 rounded-full transition-colors duration-100 ${
                isPlayed ? "bg-[#2563EB]" : "bg-[#CBD5E1]"
              }`}
              style={{ height: `${Math.round(amp * 100)}%` }}
            />
          );
        })}

        {/* Playhead scrub line */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 w-[2px] rounded-full bg-[#2563EB] shadow-[0_0_0_2px_rgba(255,255,255,0.9)]"
          style={{ left: `calc(${progress * 100}% - 1px)` }}
        />
      </div>

      {/* Time & Speed */}
      <div className="flex shrink-0 items-center gap-2 pr-1">
        <div className="flex flex-col items-end text-[11px] leading-tight tabular-nums">
          <span className="font-semibold text-[#0F172A]">{formatTime(currentTime)}</span>
          <span className="text-[#64748B]">/ {formatTime(duration)}</span>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setSpeedOpen((prev) => !prev)}
            aria-label="Vitesse de lecture"
            className="flex items-center gap-0.5 rounded-full border border-[#0F172A]/[0.08] bg-white px-2.5 py-1 text-xs font-medium text-[#334155] shadow-2xs transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <span className="tabular-nums">{playbackRate.toFixed(playbackRate % 1 === 0 ? 1 : 2).replace(/0$/, "")}x</span>
            <ChevronDown className="size-3 text-[#64748B]" aria-hidden="true" />
          </button>

          {speedOpen ? (
            <div className="absolute right-0 bottom-full z-20 mb-1.5 min-w-[76px] rounded-xl border border-[#0F172A]/[0.08] bg-white p-1 shadow-lg">
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => {
                    setPlaybackRate(rate);
                    setSpeedOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1 text-xs tabular-nums transition-colors ${
                    playbackRate === rate
                      ? "bg-[#EFF6FF] font-semibold text-[#2563EB]"
                      : "text-[#334155] hover:bg-[#F8FAFC]"
                  }`}
                >
                  <span>{rate}x</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
