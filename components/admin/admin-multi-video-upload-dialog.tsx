"use client";

import * as React from "react";
import { CheckCircle2, Film, LoaderCircle, Trash2, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";

import { createLessonAction } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatBytes } from "@/lib/format";

type VideoQueueItem = {
  id: string;
  file: File;
  title: string;
  status: "pending" | "uploading" | "done" | "error";
  error?: string;
};

type AdminMultiVideoUploadDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  unitId: string;
  unitTitle: string;
  nextLessonOrder: number;
  onUploaded: () => void;
};

function titleFromFilename(filename: string): string {
  return filename.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim() || "Untitled video";
}

export function AdminMultiVideoUploadDialog({
  open,
  onOpenChange,
  courseId,
  unitId,
  unitTitle,
  nextLessonOrder,
  onUploaded,
}: AdminMultiVideoUploadDialogProps) {
  const [items, setItems] = React.useState<VideoQueueItem[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!open) {
      setItems([]);
      setUploading(false);
    }
  }, [open]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const newItems: VideoQueueItem[] = files.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      file,
      title: titleFromFilename(file.name),
      status: "pending",
    }));

    setItems((prev) => [...prev, ...newItems]);
    e.target.value = "";
  };

  const updateTitle = (id: string, title: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, title } : item)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUploadAll = async () => {
    const pending = items.filter((i) => i.status === "pending" || i.status === "error");
    if (pending.length === 0) return;

    setUploading(true);
    let successCount = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || (item.status !== "pending" && item.status !== "error")) continue;

      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, status: "uploading", error: undefined } : x)),
      );

      try {
        const lessonResult = await createLessonAction({
          title: item.title.trim() || titleFromFilename(item.file.name),
          description: "",
          courseId,
          unitId,
          lessonOrder: nextLessonOrder + i,
          durationSeconds: null,
          isFree: false,
          isPublished: false,
          sections: {},
        });

        if (!lessonResult.ok) {
          throw new Error(lessonResult.error || "Failed to create lesson");
        }

        const formData = new FormData();
        formData.append("file", item.file);

        const uploadRes = await fetch(
          `/api/admin/lessons/${encodeURIComponent(lessonResult.id)}/video`,
          {
            method: "POST",
            body: formData,
          },
        );

        if (!uploadRes.ok) {
          const errData = (await uploadRes.json().catch(() => null)) as { error?: string } | null;
          throw new Error(errData?.error || `Upload failed (${uploadRes.status})`);
        }

        successCount++;
        setItems((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, status: "done" } : x)),
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "Upload failed";
        setItems((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, status: "error", error: message } : x)),
        );
      }
    }

    setUploading(false);
    if (successCount > 0) {
      toast.success(`${successCount} video${successCount > 1 ? "s" : ""} uploaded to "${unitTitle}"`);
      onUploaded();
    }
  };

  const pendingCount = items.filter((i) => i.status === "pending" || i.status === "error").length;

  return (
    <Dialog open={open} onOpenChange={(next) => !uploading && onOpenChange(next)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Upload Multiple Videos</DialogTitle>
          <DialogDescription>
            Add multiple videos at once to part <span className="font-semibold text-foreground">{unitTitle}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            multiple
            className="hidden"
            onChange={handleFilesSelected}
          />

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/30 p-6 text-center transition-colors hover:bg-muted/50 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="size-6 text-muted-foreground" aria-hidden="true" />
            <span className="text-sm font-medium text-foreground">
              Click to select multiple video files
            </span>
            <span className="text-xs text-muted-foreground">
              MP4, WebM, MOV — each file will be created as a lesson in this part
            </span>
          </button>

          {items.length > 0 ? (
            <div className="max-h-64 overflow-y-auto flex flex-col gap-2 pr-1">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-lg border border-border bg-card p-2.5"
                >
                  <Film className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <Input
                      value={item.title}
                      disabled={uploading || item.status === "done"}
                      onChange={(e) => updateTitle(item.id, e.target.value)}
                      className="h-8 text-sm"
                      placeholder="Video title"
                    />
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{formatBytes(item.file.size)}</span>
                      {item.error ? (
                        <span className="text-destructive truncate">{item.error}</span>
                      ) : null}
                    </div>
                  </div>

                  {item.status === "uploading" ? (
                    <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
                  ) : item.status === "done" ? (
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                  ) : item.status === "error" ? (
                    <XCircle className="size-4 shrink-0 text-destructive" />
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0"
                      disabled={uploading}
                      onClick={() => removeItem(item.id)}
                      aria-label="Remove video"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={uploading}
            onClick={() => onOpenChange(false)}
          >
            {items.some((i) => i.status === "done") && pendingCount === 0 ? "Close" : "Cancel"}
          </Button>
          <Button
            type="button"
            disabled={uploading || pendingCount === 0}
            onClick={() => void handleUploadAll()}
          >
            {uploading ? (
              <>
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <Upload className="size-4" aria-hidden="true" />
                <span>Upload {pendingCount > 0 ? `(${pendingCount})` : ""}</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
