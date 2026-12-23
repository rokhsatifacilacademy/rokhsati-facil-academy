"use client";

import { Bike } from "lucide-react";
import { useState } from "react";

import { AudioWaveformPlayer } from "@/components/voice/audio-waveform-player";
import { TranscriptPanel } from "@/components/voice/transcript-panel";
import {
  useVoiceMessageTranscription,
  type VoiceMessageRecord,
} from "@/hooks/use-voice-message-transcription";

function countryCodeToFlag(code: string): string {
  const upper = code.trim().toUpperCase();
  if (upper.length !== 2) return "";
  const first = upper.codePointAt(0);
  const second = upper.codePointAt(1);
  if (!first || !second) return "";
  return String.fromCodePoint(first + 127397, second + 127397);
}

function formatRelativeFrench(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffMins = Math.max(0, Math.floor(diffMs / 60000));
  if (diffMins < 1) return "À l'instant";
  if (diffMins < 60) return `Il y a ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `Il y a ${diffDays} j`;
}

export interface VoiceMessageCardProps {
  initialMessage: VoiceMessageRecord;
  bucketName?: string;
  isPublicBucket?: boolean;
  isOnline?: boolean;
  onTranslate?: (text: string) => Promise<string> | string;
}

export function VoiceMessageCard({
  initialMessage,
  bucketName = "voice-messages",
  isPublicBucket = false,
  isOnline = true,
  onTranslate,
}: VoiceMessageCardProps) {
  const { message, audioUrl, retryTranscription } = useVoiceMessageTranscription({
    initialMessage,
    bucketName,
    isPublicBucket,
  });

  const [seekToSeconds, setSeekToSeconds] = useState<number | null>(null);
  const flag = countryCodeToFlag(message.country_code);

  return (
    <article className="w-full max-w-[520px] rounded-[24px] border border-[#0F172A]/[0.06] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_rgba(15,23,42,0.06)]">
      {/* Header Row */}
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          {/* Avatar + Online Dot */}
          <div className="relative shrink-0">
            {message.avatar_url ? (
              <img
                src={message.avatar_url}
                alt={message.display_name}
                className="size-12 rounded-full object-cover"
              />
            ) : (
              <div className="flex size-12 items-center justify-center rounded-full bg-[#F1F5F9] text-base font-semibold text-[#0F172A]">
                {message.display_name.charAt(0).toUpperCase()}
              </div>
            )}
            {isOnline ? (
              <span
                aria-label="En ligne"
                className="absolute right-0 bottom-0 size-3.5 rounded-full bg-[#22C55E] ring-2 ring-white"
              />
            ) : null}
          </div>

          {/* Name, Location, Presence */}
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#0F172A]">
              {message.display_name}
            </h3>
            <p className="flex items-center gap-1.5 truncate text-[13px] text-[#64748B]">
              <span>
                {message.country_code.toUpperCase()} • {message.country_label}
              </span>
              {flag ? <span aria-hidden="true">{flag}</span> : null}
            </p>
            <p className="truncate text-[12px] text-[#94A3B8]">
              {isOnline ? "En ligne" : "Hors ligne"} • {formatRelativeFrench(message.last_seen_at)}
            </p>
          </div>
        </div>

        {/* Category Pill */}
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-medium text-[#1E3A8A]">
          <Bike className="size-3.5" aria-hidden="true" />
          <span>{message.category_label}</span>
        </span>
      </header>

      {/* Audio Player Bar */}
      <div className="mt-5">
        <AudioWaveformPlayer
          audioUrl={audioUrl}
          initialDuration={message.duration_seconds}
          seekToSeconds={seekToSeconds}
          onSeekConsumed={() => setSeekToSeconds(null)}
        />
      </div>

      {/* Transcription Panel */}
      <div className="mt-4">
        <TranscriptPanel
          status={message.transcript_status}
          text={message.transcript_text}
          language={message.transcript_language}
          durationSeconds={message.duration_seconds}
          error={message.transcript_error}
          onRetry={() => void retryTranscription()}
          onSeekToStart={(sec) => setSeekToSeconds(sec)}
          onTranslate={onTranslate}
        />
      </div>
    </article>
  );
}
