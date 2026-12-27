"use client";

import * as React from "react";
import { CheckCircle2, CircleAlert, LoaderCircle, Maximize2, PlayCircle, RotateCcw, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { notifyMediaPlay, onOtherMediaPlay } from "@/lib/media-coordinator";
import { cn } from "@/lib/utils";

type ViewerRole = "guest" | "student" | "admin";

type ProgressSnapshot = {
  watchedSeconds: number;
  completed: boolean;
  progressPercent: number;
};

type LessonWatchPlayerProps = {
  lessonId: string;
  title: string;
  posterUrl: string | null;
  viewer: ViewerRole;
  initialProgress: ProgressSnapshot | null;
  durationSeconds: number | null;
  googleDriveEmbedUrl?: string | null;
};

const SAVE_INTERVAL_SECONDS = 8;

function LessonWatchPlayer({
  lessonId,
  title,
  posterUrl,
  viewer,
  initialProgress,
  durationSeconds,
  googleDriveEmbedUrl,
}: LessonWatchPlayerProps) {
  const t = useTranslations("Public.watch");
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

  const canTrack = viewer === "student";

  // Pause video and release the media source when the user navigates away or
  // hides the tab so audio does not keep playing on another screen.
  // Re-runs when the lesson changes so the previous video is stopped before
  // the new one starts (Next.js may reuse the component instance across
  // dynamic-route navigations).
  React.useEffect(() => {
    const mediaId = `lesson-video-${lessonId}`;
    const unsubscribeMedia = onOtherMediaPlay(mediaId, () => {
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
  }, [lessonId]);

  const saveProgress = React.useCallback(
    async (watchedSeconds: number, completed: boolean) => {
      if (!canTrack || savingRef.current) return;
      const seconds = Math.max(0, Math.floor(watchedSeconds));
      if (!completed && Math.abs(seconds - lastSavedRef.current) < 2) return;

      savingRef.current = true;
      lastSavedRef.current = seconds;
      try {
        const response = await fetch(`/api/lessons/${encodeURIComponent(lessonId)}/progress`, {
          method: "POST",
          credentials: "same-origin",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            watchedSeconds: seconds,
            completed: completed || completedRef.current,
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
        }
      } catch {
        // Progress sync is best-effort; playback continues uninterrupted.
      } finally {
        savingRef.current = false;
      }
    },
    [canTrack, lessonId],
  );

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !canTrack) return;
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

    if (Math.abs(current - lastSavedRef.current) >= SAVE_INTERVAL_SECONDS) {
      void saveProgress(current, completedRef.current);
    }
  };

  const handlePause = () => {
    const video = videoRef.current;
    if (!video || !canTrack) return;
    void saveProgress(video.currentTime, completedRef.current);
  };

  const handleEnded = () => {
    const video = videoRef.current;
    if (!video || !canTrack) return;
    completedRef.current = true;
    void saveProgress(durationSeconds ?? video.currentTime, true);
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

  if (googleDriveEmbedUrl) {
    return (
      <GoogleDrivePlayer
        key={googleDriveEmbedUrl}
        lessonId={lessonId}
        viewer={viewer}
        googleDriveEmbedUrl={googleDriveEmbedUrl}
        posterUrl={posterUrl}
        title={title}
        initialProgress={initialProgress}
      />
    );
  }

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
              <span>{t("videoRetry" as never)}</span>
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
              src={`/api/lessons/${encodeURIComponent(lessonId)}/play`}
              aria-label={`${t("videoLabel")}: ${title}`}
              className="size-full object-contain"
              onLoadedMetadata={() => setLoading(false)}
              onCanPlay={() => setLoading(false)}
              onPlay={() => notifyMediaPlay(`lesson-video-${lessonId}`)}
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

      {canTrack ? (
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
      ) : null}

      {viewer === "guest" ? (
        <p className={cn("flex items-start gap-2 text-caption text-muted-foreground")}>
          <PlayCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t("signInToTrack")}</span>
        </p>
      ) : null}
    </div>
  );
}

type GoogleDrivePlayerProps = {
  lessonId: string;
  viewer: ViewerRole;
  googleDriveEmbedUrl: string;
  posterUrl: string | null;
  title: string;
  initialProgress: ProgressSnapshot | null;
};

function GoogleDrivePlayer({
  lessonId,
  viewer,
  googleDriveEmbedUrl,
  posterUrl,
  title,
  initialProgress,
}: GoogleDrivePlayerProps) {
  const t = useTranslations("Public.watch");
  const pathname = usePathname();
  const isOnCourseRoute = pathname?.includes("/courses/") ?? false;
  const gdriveContainerRef = React.useRef<HTMLDivElement | null>(null);
  const gdriveIframeRef = React.useRef<HTMLIFrameElement>(null);
  const [gdriveStarted, setGdriveStarted] = React.useState(false);
  const [isFullscreenFallback, setIsFullscreenFallback] = React.useState(false);

  const canTrack = viewer === "student";
  const completedRef = React.useRef(initialProgress?.completed ?? false);
  const lastSavedRef = React.useRef<number>(initialProgress?.watchedSeconds ?? 0);
  const [progress, setProgress] = React.useState<ProgressSnapshot>(
    initialProgress ?? { watchedSeconds: 0, completed: false, progressPercent: 0 },
  );
  const savingRef = React.useRef(false);

  const saveProgress = React.useCallback(
    async (watchedSeconds: number, completed: boolean) => {
      if (!canTrack || savingRef.current) return;
      const seconds = Math.max(0, Math.floor(watchedSeconds));
      savingRef.current = true;
      lastSavedRef.current = seconds;
      try {
        const response = await fetch(`/api/lessons/${encodeURIComponent(lessonId)}/progress`, {
          method: "POST",
          credentials: "same-origin",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            watchedSeconds: seconds,
            completed: completed || completedRef.current,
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
        }
      } catch {
        // Progress sync is best-effort; playback continues uninterrupted.
      } finally {
        savingRef.current = false;
      }
    },
    [canTrack, lessonId],
  );

  // Blank the iframe src synchronously before DOM detachment (useLayoutEffect)
  // when navigating away from /courses/, unmounting, or on browser back/hide.
  // Cross-origin iframes cannot be paused directly, so setting src = "about:blank"
  // while the DOM node is still attached stops audio immediately.
  React.useLayoutEffect(() => {
    const iframe = gdriveIframeRef.current;

    if (!isOnCourseRoute) {
      if (iframe) {
        iframe.src = "about:blank";
      }
      setGdriveStarted(false);
    }

    const stopIframe = () => {
      const current = gdriveIframeRef.current ?? iframe;
      if (current) {
        try {
          current.contentWindow?.postMessage('{"event":"command","func":"pauseVideo","args":""}', "*");
        } catch {
          // Cross-origin postMessage may be ignored; blanking src stops playback.
        }
        current.src = "about:blank";
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopIframe();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", stopIframe);
    window.addEventListener("popstate", stopIframe);
    const unsubscribeMedia = onOtherMediaPlay(`gdrive-${googleDriveEmbedUrl}`, () => {
      stopIframe();
      setGdriveStarted(false);
    });

    return () => {
      unsubscribeMedia();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", stopIframe);
      window.removeEventListener("popstate", stopIframe);
      stopIframe();
    };
  }, [googleDriveEmbedUrl, isOnCourseRoute]);

  const handleGdriveStarted = async () => {
    notifyMediaPlay(`gdrive-${googleDriveEmbedUrl}`);
    setGdriveStarted(true);
    // Record initial progress when playback begins (mirrors the native video branch).
    if (canTrack) {
      void saveProgress(0, completedRef.current);
    }
  };

  const handleMarkComplete = async () => {
    if (!canTrack) return;
    completedRef.current = true;
    void saveProgress(progress.watchedSeconds, true);
  };

  const handleGdriveFullscreen = React.useCallback(async () => {
    const el = gdriveContainerRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!el) return;

    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        return;
      }
      if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
        return;
      }
    } catch {
      // iOS Safari / cross-origin iframe fallback
    }
    setIsFullscreenFallback(true);
  }, []);

  return (
    <div className="flex flex-col gap-3 min-w-0 w-full">
      <div
        ref={gdriveContainerRef}
        onContextMenu={(e) => e.preventDefault()}
        className={cn(
          "select-none bg-black",
          isFullscreenFallback
            ? "fixed inset-0 z-50 w-full h-[100dvh]"
            : "relative w-full aspect-video overflow-hidden rounded-xl",
        )}
      >
        {!gdriveStarted && posterUrl ? (
          <button
            type="button"
            onClick={handleGdriveStarted}
            aria-label={t("playLabel", { title })}
            className="group absolute inset-0 z-20 flex items-center justify-center bg-black/20 cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl}
              alt={title}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <span className="relative z-10 flex size-16 items-center justify-center rounded-full bg-white/95 text-[#0A2540] shadow-xl transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <PlayCircle className="size-8" aria-hidden="true" />
            </span>
          </button>
        ) : isOnCourseRoute ? (
          <>
            <iframe
              key={`${googleDriveEmbedUrl}-${pathname}`}
              ref={gdriveIframeRef}
              src={gdriveStarted ? `${googleDriveEmbedUrl}?autoplay=1` : googleDriveEmbedUrl}
              title={title}
              allow="autoplay; fullscreen; picture-in-picture"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              style={{ width: "100%", height: "100%" }}
              className="absolute inset-0 h-full w-full border-0"
            />
            {/* Small blocker for the top-right Google Drive pop-out icon; kept small so it never covers the visible video frame. */}
            <div aria-hidden="true" className="absolute top-0 right-0 w-8 h-6 z-10" />
          </>
        ) : null}

        {isFullscreenFallback ? (
          <button
            type="button"
            onClick={() => setIsFullscreenFallback(false)}
            className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/80 px-3 py-1.5 text-xs font-semibold text-white border border-white/25 shadow-lg cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
            <span>Fermer</span>
          </button>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex justify-end w-full">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleGdriveFullscreen()}
            className="w-full rounded-xl justify-center gap-2"
          >
            <Maximize2 className="size-4" aria-hidden="true" />
            <span>{t("fullscreen")}</span>
          </Button>
        </div>
        {canTrack && gdriveStarted ? (
          <div className="flex items-center justify-between gap-2 text-caption text-muted-foreground">
            <span>{progress.completed ? t("completedNotice") : t("progressSaved")}</span>
            <Button
              type="button"
              variant={completedRef.current ? "secondary" : "outline"}
              size="sm"
              onClick={handleMarkComplete}
              disabled={completedRef.current}
            >
              {completedRef.current
                ? t("completedNotice")
                : t("markComplete")}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export { LessonWatchPlayer };
export type { ViewerRole };
