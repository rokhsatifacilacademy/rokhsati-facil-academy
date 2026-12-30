"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, Film, LoaderCircle, Pause, PlayCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Video = {
  id: string;
  lessonId: string;
  lessonTitle: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description: string;
  videoStoragePath: string | null;
  videoMimeType: string | null;
  durationSeconds: number | null;
  position: number;
  isActive: boolean;
  passingScore: number;
  createdAt: string;
  updatedAt: string;
};

type VideoProgress = {
  videoId: string;
  lastPosition: number;
  watchedSeconds: number;
  completed: boolean;
  progressPercent: number;
  completedAt: string | null;
};

type LessonVideoPlayerProps = {
  locale?: string;
  lessonId: string;
  lessonTitle: string;
  videos: Video[];
  progressByVideo: Map<string, VideoProgress>;
  currentVideoId: string | null;
  onVideoChange?: (videoId: string) => void;
  onVideoComplete?: (videoId: string) => void;
  canSubmit?: boolean;
};

export function LessonVideoPlayer({
  locale = "es",
  lessonId,
  lessonTitle,
  videos,
  progressByVideo,
  currentVideoId,
  onVideoChange,
  onVideoComplete,
  canSubmit = false,
}: LessonVideoPlayerProps) {
  const t = useTranslations("videoQuiz");
  const [playing, setPlaying] = React.useState(false);
  const [currentVideoIdx, setCurrentVideoIdx] = React.useState(
    videos.findIndex((v) => v.id === currentVideoId) >= 0
      ? videos.findIndex((v) => v.id === currentVideoId)
      : 0,
  );
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const videoRef = React.useRef<HTMLVideoElement>(null);

  const currentVideo = videos[currentVideoIdx];
  const progress = currentVideo ? progressByVideo.get(currentVideo.id) : undefined;
  const isCompleted = currentVideo ? progressByVideo.get(currentVideo.id)?.completed : false;
  const isFirst = currentVideoIdx === 0;
  const isLast = currentVideoIdx === videos.length - 1;

  const videoSrc = currentVideo?.videoStoragePath
    ? `/api/lessons/${encodeURIComponent(lessonId)}/videos/${encodeURIComponent(currentVideo.id)}/play`
    : "";

  const handleVideoEnded = () => {
    if (isLast) {
      if (onVideoComplete) {
        onVideoComplete(currentVideo!.id);
      }
    } else {
      setCurrentVideoIdx(currentVideoIdx + 1);
      if (onVideoChange) {
        onVideoChange(videos[currentVideoIdx + 1].id);
      }
    }
  };

  const handlePrev = () => {
    if (currentVideoIdx > 0) {
      setCurrentVideoIdx(currentVideoIdx - 1);
      if (onVideoChange) {
        onVideoChange(videos[currentVideoIdx - 1].id);
      }
    }
  };

  const handleNext = () => {
    if (currentVideoIdx < videos.length - 1) {
      setCurrentVideoIdx(currentVideoIdx + 1);
      if (onVideoChange) {
        onVideoChange(videos[currentVideoIdx + 1].id);
      }
    }
  };

  const togglePlaying = () => setPlaying((p) => !p);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  if (!currentVideo) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Video Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Film className="size-5 text-primary" aria-hidden="true" />
            <span className="text-small font-semibold text-foreground">
              {currentVideoIdx + 1}. {currentVideo.title}
            </span>
          </div>
          <div className="flex items-center gap-1 text-caption text-muted-foreground">
            <span>{currentVideoIdx + 1}</span>
            <span>/</span>
            <span>{videos.length}</span>
          </div>
        </div>

        <p className="text-small text-muted-foreground">{currentVideo.description}</p>
      </div>

      {/* Video Player */}
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
        {videoSrc ? (
          <video
            ref={videoRef}
            src={videoSrc}
            controls
            playsInline
            preload="metadata"
            autoPlay
            onEnded={handleVideoEnded}
            onPause={() => setPlaying(false)}
            onPlay={() => setPlaying(true)}
            onLoadedMetadata={(e) => {
              setDuration((e.target as HTMLMediaElement).duration || 0);
            }}
            onTimeUpdate={(e) => {
              setCurrentTime((e.target as HTMLMediaElement).currentTime || 0);
            }}
            className="w-full h-full object-contain"
            aria-label={currentVideo.title}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center rounded-lg border border-border bg-surface">
            <span className="text-caption text-muted-foreground">{t("videoUnavailable")}</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center rounded-lg border border-border bg-black">
          {playing ? (
            <button
              type="button"
              onClick={togglePlaying}
              className="flex items-center justify-center rounded-full bg-black/50 text-white"
            >
              <Pause className="size-8" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={togglePlaying}
              className="flex items-center justify-center rounded-full bg-black/50 text-white"
            >
              <PlayCircle className="size-8" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 text-caption text-muted-foreground">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
        <input
          type="range"
          min="0"
          max={duration || 1}
          value={currentTime}
          onChange={(e) => {
            const newTime = Number(e.target.value);
            setCurrentTime(newTime);
            if (videoRef.current) {
              videoRef.current.currentTime = newTime;
            }
          }}
          className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer"
        />
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isFirst}
          onClick={handlePrev}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t("previous")}</span>
        </Button>
        <Button
          type="button"
          variant="default"
          size="sm"
          onClick={handleNext}
          disabled={isLast}
        >
          <span>{isLast ? t("finish") : t("next")}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export { LessonVideoPlayer };
