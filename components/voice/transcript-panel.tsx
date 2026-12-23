"use client";

import {
  AudioLines,
  Check,
  Copy,
  Globe,
  Languages,
  Play,
  RotateCcw,
  Share2,
} from "lucide-react";
import { useState } from "react";

import type { TranscriptStatus } from "@/hooks/use-voice-message-transcription";

function formatRangeTime(seconds: number | null): string {
  const safe = Math.max(0, Math.floor(seconds ?? 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatLanguageLabel(code: string | null): string {
  switch (code?.toLowerCase()) {
    case "fr":
      return "FR • Français";
    case "ar":
      return "AR • Arabe";
    case "en":
      return "EN • English";
    case "es":
      return "ES • Español";
    default:
      return code ? `${code.toUpperCase()} • Détecté` : "Auto • Détecté";
  }
}

export interface TranscriptPanelProps {
  status: TranscriptStatus;
  text: string | null;
  language: string | null;
  durationSeconds: number | null;
  error: string | null;
  onRetry: () => void;
  onSeekToStart: (seconds: number) => void;
  onTranslate?: (text: string) => Promise<string> | string;
}

export function TranscriptPanel({
  status,
  text,
  language,
  durationSeconds,
  error,
  onRetry,
  onSeekToStart,
  onTranslate,
}: TranscriptPanelProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [showTranslated, setShowTranslated] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);

  const displayedText = showTranslated && translatedText ? translatedText : text;

  const handleCopy = async () => {
    if (!displayedText) return;
    try {
      await navigator.clipboard.writeText(displayedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleShare = async () => {
    if (!displayedText) return;
    try {
      if (navigator.share) {
        await navigator.share({ text: displayedText });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setShared(true);
        setTimeout(() => setShared(false), 2000);
      }
    } catch {
      // User cancelled share
    }
  };

  const handleTranslate = async () => {
    if (!text) return;
    if (translatedText) {
      setShowTranslated((prev) => !prev);
      return;
    }
    if (!onTranslate) return;

    setIsTranslating(true);
    try {
      const result = await onTranslate(text);
      setTranslatedText(result);
      setShowTranslated(true);
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <div className="rounded-[18px] border border-[#0F172A]/[0.07] bg-[#FAFBFD] p-4 sm:p-5">
      {/* Top Metadata Row */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#0F172A]/[0.08] bg-white px-3 py-1 text-xs font-medium text-[#334155] shadow-2xs transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <AudioLines className="size-3.5 text-[#2563EB]" aria-hidden="true" />
          <span>CC • Transcription</span>
        </button>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F172A]/[0.07] bg-white px-2.5 py-1 text-xs font-medium text-[#475569]">
          <Globe className="size-3.5 text-[#64748B]" aria-hidden="true" />
          <span>{formatLanguageLabel(language)}</span>
        </span>
      </div>

      {/* Collapsible Body */}
      {isExpanded ? (
        <div className="mt-3.5 transition-all duration-200">
          {status === "pending" || status === "processing" ? (
            <div className="space-y-2.5 py-1" aria-live="polite">
              <div className="h-3.5 w-11/12 animate-pulse rounded-full bg-[#E2E8F0]" />
              <div className="h-3.5 w-4/5 animate-pulse rounded-full bg-[#E2E8F0]" />
              <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-[#E2E8F0]" />
              <p className="pt-1 text-xs font-medium text-[#64748B]">
                Transcription en cours...
              </p>
            </div>
          ) : status === "failed" ? (
            <div className="flex flex-col items-start gap-2.5 rounded-xl border border-red-200/80 bg-red-50/70 p-3 text-xs text-red-700">
              <p>{error || "La transcription a échoué."}</p>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700 transition-colors hover:bg-red-50"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Réessayer</span>
              </button>
            </div>
          ) : (
            <p className="text-[15px] leading-[1.6] text-[#1E293B]">
              {displayedText || "Aucune transcription disponible."}
            </p>
          )}

          {/* Bottom Footer Row */}
          {status === "completed" && displayedText ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#0F172A]/[0.06] pt-3">
              <button
                type="button"
                onClick={() => onSeekToStart(0)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] tabular-nums transition-colors hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
              >
                <Play className="size-3 fill-current" aria-hidden="true" />
                <span>0:00 - {formatRangeTime(durationSeconds)}</span>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F172A]/[0.08] bg-white px-2.5 py-1 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  {copied ? (
                    <>
                      <Check className="size-3.5 text-[#22C55E]" aria-hidden="true" />
                      <span>Copié ✓</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5 text-[#64748B]" aria-hidden="true" />
                      <span>Copier</span>
                    </>
                  )}
                </button>

                {onTranslate ? (
                  <button
                    type="button"
                    disabled={isTranslating}
                    onClick={() => void handleTranslate()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F172A]/[0.08] bg-white px-2.5 py-1 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-50"
                  >
                    <Languages className="size-3.5 text-[#64748B]" aria-hidden="true" />
                    <span>{showTranslated ? "Original" : "Traduire"}</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  aria-label="Partager"
                  className="inline-flex size-7 items-center justify-center rounded-lg border border-[#0F172A]/[0.08] bg-white text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  {shared ? (
                    <Check className="size-3.5 text-[#22C55E]" aria-hidden="true" />
                  ) : (
                    <Share2 className="size-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
