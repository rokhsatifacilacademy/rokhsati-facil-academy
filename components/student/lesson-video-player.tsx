"use client";

import * as React from "react";
import { CheckCircle2, CircleAlert, LoaderCircle, PlayCircle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useTranslations } from "next-intl";
import { notifyMediaPlay, onOtherMediaPlay } from "@/lib/media-coordinator";
import { cn } from "@/lib/utils";

type ProgressSnapshot = {
  watchedSeconds: number;
  completed: boolean;
  progressPercent: number;
  lastPosition?: number;
};

type LessonVideoPlayerProps = {
  videoId: string;
  title: string;
  durationSeconds: number | null;
  posterUrl: string | null;
  initialProgress: ProgressSnapshot | null;
  onComplete?: () => void;
};

/**
 * Premium video player for a single lesson video.
 *
 * Playback URLs are never stored in the browser: the video element loads
 * `/api/videos/{videoId}/play`, which authorizes the viewer server-side and
 * issues a short-lived signed storage URL (HTTP Range delivery supported).
 * Progress is persisted to `video_progress` only for active students.
 */
export function LessonVideoPlayer({
  videoId,
  title,
  durationSeconds,
  posterUrl,
  initialProgress,
  onComplete,
}: LessonVideoPlayerProps) {
  const t = useTranslations("Student.watch");
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const lastSavedRef = React.useRef<number>(initialProgress?.watchedSeconds ?? 0);
  const savingRef = React.useRef(false);
  const completedRef = React.useRef(initialProgress?.completed ?? false);
  const [progress, setProgress] = React.useState<ProgressSnapshot>(
    initialProgress ?? { watchedSeconds: 0, completed: false, progressPercent: 0 },
  );
  const [loading, setLoading] = React.useState(true);
  const [errored, setErrored] = React.useState(false);
  const [retryKey, setRetryKey] = React.useState(0);

  const canTrack = true; // This page is student-only; guards run server-side.

  // Pause video and release the media source when navigating away, hiding the
  // tab, or when another media starts playing so audio never overlaps.
  React.useEffect(() => {
    const unsubscribeMedia = onOtherMediaPlay(`lesson-video-${videoId}`, () => {
      const video = videoRef.current;
      if (video && !video.paused) {
        video.pause();
      }
    });

    const handleVisibilityChange = () => {
      const video = videoRef.current;
      if (document.visibilityState === "hidden" && video) {
        video.pause();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      unsubscribeMedia();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    };
  }, [videoId]);

  const saveProgress = React.useCallback(
    async (watchedSeconds: number, completed: boolean) => {
      if (savingRef.current) return;
      const seconds = Math.max(0, Math.floor(watchedSeconds));
      if (!completed && Math.abs(seconds - lastSavedRef.current) < 2) return;

      savingRef.current = true;
      lastSavedRef.current = seconds;
      try {
        const response = await fetch(`/api/videos/${encodeURIComponent(videoId)}/progress`, {
          method: "POST",
          credentials: "same-origin",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            watchedSeconds: seconds,
            completed: completed || completedRef.current,
            lastPosition: seconds,
            durationSeconds,
          }),
        });
        if (!response.ok) return;
        const payload = (await response.json()) as {
          ok?: boolean;
          progress?: ProgressSnapshot;
        };
        if (payload.ok && payload.progress) {
          completedRef.current = payload.progress.completed;
          setProgress(payload.progress);
          if (payload.progress.completed && !initialProgress?.completed && onComplete) {
            onComplete();
          }
        }
      } catch {
        // Progress sync is best-effort; playback continues uninterrupted.
      } finally {
        savingRef.current = false;
      }
    },
    [videoId, durationSeconds, initialProgress?.completed, onComplete],
  );

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    const current = video.currentTime;
    const effectiveDuration =
      durationSeconds && durationSeconds > 0
        ? durationSeconds
        : Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : null;
    const reachedEnd =
      effectiveDuration !== null && current >= Math.max(1, effectiveDuration * 0.95);

    if (reachedEnd && !completedRef.current) {
      completedRef.current = true;
      void saveProgress(effectiveDuration ?? current, true);
      return;
    }

    if (Math.abs(current - lastSavedRef.current) >= 8) {
      void saveProgress(current, completedRef.current);
    }
  };

  const handlePause = () => {
    const video = videoRef.current;
    if (!video) return;
    void saveProgress(video.currentTime, completedRef.current);
  };

  const handleEnded = () => {
    const video = videoRef.current;
    if (!video) return;
    completedRef.current = true;
    void saveProgress(durationSeconds ?? video.currentTime, true);
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    setLoading(false);
    // Restore the student's last playback position when resuming.
    if (initialProgress?.lastPosition && initialProgress.lastPosition > 0) {
      const safePosition = Math.min(
        initialProgress.lastPosition,
        durationSeconds ?? Number.MAX_SAFE_INTEGER,
      );
      try {
        video.currentTime = safePosition;
      } catch {
        // Position restore is best-effort.
      }
    }
  };

  const handleRetry = () => {
    setErrored(false);
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const statusLabel = progress.completed
    ? t("progressCompleted")
    : progress.watchedSeconds > 0
      ? t("progressInProgress")
      : t("progressNotStarted");

  return (
    <div className="flex flex-col gap-4">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
        {errored ? (
          <div
            role="alert"
            className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center text-surface"
          >
            <CircleAlert className="size-8 text-warning" aria-hidden="true" />
            <p className="max-w-md text-small">{t("videoError")}</p>
            <Button type="button" variant="outline" size="sm" onClick={handleRetry}>
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>{t("videoRetry")}</span>
            </Button>
          </div>
        ) : (
          <>
            <video
              key={retryKey}
              ref={videoRef}
              controls
              playsInline
              preload="metadata"
              poster={posterUrl ?? undefined}
              src={`/api/videos/${encodeURIComponent(videoId)}/play`}
              aria-label={`${t("videoLabel")}: ${title}`}
              className="size-full object-contain"
              onLoadedMetadata={handleLoadedMetadata}
              onCanPlay={() => setLoading(false)}
              onPlay={() => notifyMediaPlay(`lesson-video-${videoId}`)}
              onTimeUpdate={handleTimeUpdate}
              onPause={handlePause}
              onEnded={handleEnded}
              onError={() => {
                setLoading(false);
                setErrored(true);
              }}
            />
            {loading ? (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 bg-black/55 text-caption font-semibold text-surface"
                role="status"
              >
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                <span>{t("videoLoading")}</span>
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-body font-semibold text-foreground">{t("progressTitle")}</h2>
          <span className="text-caption font-semibold text-primary">
            {t("progressPercent", { percent: progress.progressPercent })}
          </span>
        </div>
        <Progress
          value={progress.progressPercent}
          aria-label={t("progressTitle")}
          className="mt-3"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-caption text-muted-foreground">
          <span>{statusLabel}</span>
          {progress.completed ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-success">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              {t("completedNotice")}
            </span>
          ) : (
            <span>{t("progressSaved")}</span>
          )}
        </div>
      </div>
    </div>
  );
}
