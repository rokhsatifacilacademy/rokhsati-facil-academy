"use client";

import { createClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";

function createBrowserSupabaseClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  );
}

export type TranscriptStatus = "pending" | "processing" | "completed" | "failed";

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface VoiceMessageRecord {
  id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  country_code: string;
  country_label: string;
  category_label: string;
  last_seen_at: string;
  audio_path: string;
  duration_seconds: number | null;
  transcript_text: string | null;
  transcript_language: string | null;
  transcript_segments: TranscriptSegment[] | null;
  transcript_status: TranscriptStatus;
  transcript_error: string | null;
  created_at: string;
}

interface UseVoiceMessageTranscriptionOptions {
  initialMessage: VoiceMessageRecord;
  bucketName?: string;
  isPublicBucket?: boolean;
  autoTranscribe?: boolean;
}

export function useVoiceMessageTranscription({
  initialMessage,
  bucketName = "voice-messages",
  isPublicBucket = false,
  autoTranscribe = true,
}: UseVoiceMessageTranscriptionOptions) {
  const [message, setMessage] = useState<VoiceMessageRecord>(initialMessage);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isInvoking, setIsInvoking] = useState(false);
  const invokedOnceRef = useRef(false);

  useEffect(() => {
    setMessage(initialMessage);
  }, [initialMessage]);

  // Resolve playback URL (signed URL for private buckets, public URL otherwise)
  useEffect(() => {
    let cancelled = false;
    const supabase = createBrowserSupabaseClient();

    async function resolveUrl() {
      if (isPublicBucket) {
        const { data } = supabase.storage.from(bucketName).getPublicUrl(message.audio_path);
        if (!cancelled) setAudioUrl(data.publicUrl);
        return;
      }

      const { data, error } = await supabase.storage
        .from(bucketName)
        .createSignedUrl(message.audio_path, 3600);

      if (!cancelled && !error && data?.signedUrl) {
        setAudioUrl(data.signedUrl);
      }
    }

    void resolveUrl();
    return () => {
      cancelled = true;
    };
  }, [bucketName, isPublicBucket, message.audio_path]);

  const invokeTranscription = useCallback(async () => {
    setIsInvoking(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase.functions.invoke("transcribe-audio", {
        body: { messageId: message.id },
      });

      if (error) {
        setMessage((prev) => ({
          ...prev,
          transcript_status: "failed",
          transcript_error: error.message || "Erreur lors de la transcription.",
        }));
        return;
      }

      if (data?.status === "completed") {
        setMessage((prev) => ({
          ...prev,
          transcript_status: "completed",
          transcript_text: data.transcript_text ?? prev.transcript_text,
          transcript_language: data.transcript_language ?? prev.transcript_language,
          duration_seconds: data.duration_seconds ?? prev.duration_seconds,
          transcript_segments: data.transcript_segments ?? prev.transcript_segments,
          transcript_error: null,
        }));
      }
    } finally {
      setIsInvoking(false);
    }
  }, [message.id]);

  // Auto-trigger transcription once if pending
  useEffect(() => {
    if (
      autoTranscribe &&
      message.transcript_status === "pending" &&
      !invokedOnceRef.current
    ) {
      invokedOnceRef.current = true;
      void invokeTranscription();
    }
  }, [autoTranscribe, invokeTranscription, message.transcript_status]);

  // Subscribe to Realtime updates while pending or processing, with polling fallback
  useEffect(() => {
    if (
      message.transcript_status !== "pending" &&
      message.transcript_status !== "processing"
    ) {
      return;
    }

    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`voice_message_${message.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "voice_messages",
          filter: `id=eq.${message.id}`,
        },
        (payload: { new: unknown }) => {
          const updated = payload.new as VoiceMessageRecord;
          if (updated?.id === message.id) {
            setMessage(updated);
          }
        },
      )
      .subscribe();

    const pollInterval = setInterval(async () => {
      const { data } = await supabase
        .from("voice_messages")
        .select("*")
        .eq("id", message.id)
        .maybeSingle();

      if (data) {
        setMessage(data as VoiceMessageRecord);
      }
    }, 3500);

    return () => {
      clearInterval(pollInterval);
      void supabase.removeChannel(channel);
    };
  }, [message.id, message.transcript_status]);

  return {
    message,
    audioUrl,
    isInvoking,
    retryTranscription: invokeTranscription,
  };
}
