"use client";

import * as React from "react";
import { CheckCircle2, Lock, Play, PlayCircle } from "lucide-react";
import { useLocale } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { getPathname } from "@/i18n/navigation";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

export type PlaylistItemState = "COMPLETED" | "CURRENT" | "UNLOCKED" | "LOCKED";

export type PlaylistItem = {
  id: string;
  orderNumber: number;
  title: string;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  state: PlaylistItemState;
  isFree: boolean;
};

type LessonPlaylistSidebarProps = {
  courseTitle: string;
  items: PlaylistItem[];
  completedCount: number;
  totalCount: number;
  currentLessonId: string;
};

export function LessonPlaylistSidebar({
  courseTitle,
  items,
  completedCount,
  totalCount,
  currentLessonId,
}: LessonPlaylistSidebarProps) {
  const locale = useLocale();
  const [lockedItem, setLockedItem] = React.useState<PlaylistItem | null>(null);

  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <>
      <aside
        aria-label={`Playlist : ${courseTitle}`}
        className="flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-surface"
      >
        {/* Header & Course Progress */}
        <div className="border-b border-border/70 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-caption font-medium text-muted-foreground">
                {courseTitle}
              </p>
              <h2 className="mt-0.5 text-small font-semibold text-foreground">
                Contenu du cours
              </h2>
            </div>
            <span className="shrink-0 rounded-full bg-secondary px-2.5 py-0.5 text-caption font-semibold text-foreground">
              {completedCount} / {totalCount}
            </span>
          </div>

          <div className="mt-3 flex flex-col gap-1.5">
            <Progress value={progressPercent} aria-label="Progression du cours" className="h-1.5" />
            <p className="text-caption text-muted-foreground">
              {completedCount} / {totalCount} vidéos terminées ({progressPercent}%)
            </p>
          </div>
        </div>

        {/* Video List */}
        <ol className="flex max-h-[600px] flex-col divide-y divide-border/50 overflow-y-auto">
          {items.map((item) => {
            const isCurrent = item.id === currentLessonId || item.state === "CURRENT";
            const isCompleted = item.state === "COMPLETED";
            const isLocked = item.state === "LOCKED";
            const durationText = formatDuration(item.durationSeconds);

            const content = (
              <div
                className={cn(
                  "flex items-center gap-3 p-3 transition-colors",
                  isCurrent
                    ? "bg-primary/5"
                    : isLocked
                      ? "bg-surface hover:bg-muted/40"
                      : "bg-surface hover:bg-muted/50",
                )}
              >
                {/* Thumbnail */}
                <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-secondary">
                  {item.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      loading="lazy"
                      className={cn(
                        "size-full object-cover",
                        isLocked && "opacity-60 grayscale-[35%]",
                      )}
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center bg-secondary text-muted-foreground">
                      <PlayCircle className="size-6 opacity-60" aria-hidden="true" />
                    </div>
                  )}

                  {/* Status Overlay on Thumbnail */}
                  {isLocked ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                      <Lock className="size-4 text-white" aria-hidden="true" />
                    </div>
                  ) : isCurrent ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <Play className="size-4 fill-white text-white" aria-hidden="true" />
                    </div>
                  ) : null}

                  {durationText ? (
                    <span className="absolute end-1 bottom-1 rounded bg-black/75 px-1 py-0.5 text-[10px] font-medium leading-none text-white">
                      {durationText}
                    </span>
                  ) : null}
                </div>

                {/* Details */}
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      {String(item.orderNumber).padStart(2, "0")}
                    </span>
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        En lecture
                      </span>
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      "line-clamp-2 text-small leading-snug font-medium",
                      isCurrent
                        ? "text-primary"
                        : isLocked
                          ? "text-muted-foreground"
                          : "text-foreground",
                    )}
                  >
                    {item.title}
                  </p>
                </div>

                {/* Right Status Icon */}
                <div className="shrink-0 ps-1">
                  {isCompleted ? (
                    <CheckCircle2
                      className="size-4.5 text-success"
                      aria-label="Terminée"
                    />
                  ) : isLocked ? (
                    <Lock
                      className="size-4 text-muted-foreground/70"
                      aria-label="Verrouillée"
                    />
                  ) : isCurrent ? (
                    <PlayCircle
                      className="size-4.5 text-primary"
                      aria-label="En cours"
                    />
                  ) : null}
                </div>
              </div>
            );

            return (
              <li key={item.id}>
                {isLocked ? (
                  <button
                    type="button"
                    onClick={() => setLockedItem(item)}
                    className="w-full cursor-pointer text-start"
                    aria-label={`${item.title} (verrouillée)`}
                  >
                    {content}
                  </button>
                ) : (
                  <a
                    href={getPathname({
                      href: `/courses/${encodeURIComponent(item.id)}`,
                      locale,
                    })}
                    className="block w-full"
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    {content}
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      </aside>

      {/* Locked Video Modal */}
      <Dialog open={Boolean(lockedItem)} onOpenChange={(open) => !open && setLockedItem(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
              <Lock className="size-5" aria-hidden="true" />
            </div>
            <DialogTitle className="text-center">Vidéo verrouillée</DialogTitle>
            <DialogDescription className="text-center">
              Vous devez terminer la vidéo précédente et réussir son test de connaissances avant
              d&apos;accéder à{" "}
              <span className="font-semibold text-foreground">{lockedItem?.title}</span>.
            </DialogDescription>
          </DialogHeader>

          <ul className="flex flex-col gap-2 rounded-xl border border-border/70 bg-background p-4 text-small text-muted-foreground">
            <li className="flex items-center gap-2">
              <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              <span>Regarder la vidéo précédente jusqu&apos;au seuil requis.</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              <span>Compléter le QCM associé.</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              <span>Obtenir le score minimal requis pour débloquer la suite.</span>
            </li>
          </ul>

          <DialogFooter className="sm:justify-center">
            <Button type="button" onClick={() => setLockedItem(null)} className="w-full sm:w-auto">
              Retour à la vidéo en cours
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
