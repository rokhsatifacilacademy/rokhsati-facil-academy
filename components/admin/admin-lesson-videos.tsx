"use client";

import * as React from "react";
import { Film, LoaderCircle, Plus, Save, Trash2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type AdminVideo = {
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

type AdminLessonVideosProps = {
  lessonId: string;
  lessonTitle: string;
};

function AdminLessonVideos({
  lessonId,
  lessonTitle,
}: AdminLessonVideosProps) {
  const t = useTranslations("videoQuiz");
  const [videos, setVideos] = React.useState<AdminVideo[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingTitle, setEditingTitle] = React.useState("");
  const [editingDescription, setEditingDescription] = React.useState("");
  const [editingPosition, setEditingPosition] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    loadVideos();
  }, [lessonId]);

  async function loadVideos() {
    try {
      const res = await fetch(
        `/api/admin/lessons/${encodeURIComponent(lessonId)}/videos`,
        { credentials: "same-origin" },
      );
      const data = await res.json();
      if (res.ok) {
        setVideos((data.videos ?? []).sort((a, b) => (a.position || 0) - (b.position || 0)));
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  async function uploadVideo(file: File) {
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      toast.error(t("error.invalidVideoType"));
      return;
    }
    const maxBytes = 50 * 1024 * 1024; // 50MB
    if (file.size > maxBytes) {
      toast.error(t("error.fileTooLarge", { maxSize: "50 MB" }));
      return;
    }

    const form = new FormData();
    form.append("file", file);
    form.append("title", file.name.replace(/\.[^/.]+$/, ""));
    form.append("description", "");
    form.append("position", String(videos.length + 1));
    form.append("is_active", "true");

    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/lessons/${encodeURIComponent(lessonId)}/videos`,
        { method: "POST", body: form, credentials: "same-origin" },
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data?.video) {
        toast.success(t("uploaded"));
        setVideos((prev) => [...prev, data.video].sort((a: AdminVideo, b: AdminVideo) => a.position - b.position));
      } else {
        toast.error(data?.error || t("error.uploadFailed"));
      }
    } catch {
      toast.error(t("error.uploadFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function updateVideo(id: string) {
    const video = videos.find((v) => v.id === id);
    if (!video) return;

    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/lessons/${encodeURIComponent(lessonId)}/videos/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            title: editingTitle.trim() || video.title,
            description: editingDescription.trim(),
            position: Number.parseInt(editingPosition) || video.position,
            isActive: true,
            passingScore: video.passingScore,
          }),
        },
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data?.video) {
        toast.success(t("saved"));
        setVideos((prev) =>
          prev.map((v) => (v.id === id ? { ...v, ...data.video } : v)).sort(
            (a, b) => a.position - b.position,
          ),
        );
        setEditingId(null);
        setEditingTitle("");
        setEditingDescription("");
        setEditingPosition("");
      } else {
        toast.error(data?.error || t("error.updateFailed"));
      }
    } catch {
      toast.error(t("error.updateFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function deleteVideo(id: string) {
    if (!window.confirm(t("confirm.deleteVideo"))) return;

    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/lessons/${encodeURIComponent(lessonId)}/videos/${encodeURIComponent(id)}`,
        { method: "DELETE", credentials: "same-origin" },
      );
      if (res.ok) {
        toast.success(t("deleted"));
        setVideos((prev) => prev.filter((v) => v.id !== id));
      } else {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || t("error.deleteFailed"));
      }
    } catch {
      toast.error(t("error.deleteFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function reorderVideos(newOrder: string[]) {
    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/lessons/${encodeURIComponent(lessonId)}/videos/reorder`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ orderedVideoIds: newOrder }),
        },
      );
      if (res.ok) {
        setVideos((prev) =>
          newOrder.map((id) => prev.find((v) => v.id === id)).filter(Boolean) as AdminVideo[],
        );
      } else {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || t("error.reorderFailed"));
      }
    } catch {
      toast.error(t("error.reorderFailed"));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10">
        <LoaderCircle className="animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              {t("videoSectionTitle")}
            </h2>
            <p className="text-caption text-muted-foreground">
              {t("videoSectionDescription", { lessonTitle })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="file"
              accept="video/mp4,video/webm,.mp4,.webm"
              className="sr-only"
              ref={inputRef}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadVideo(file);
              }}
            />
            <Button
              type="button"
              variant="default"
              onClick={() => (inputRef.current as HTMLInputElement).click()}
            >
              <Upload className="size-4" aria-hidden="true" />
              <span>{t("addVideo")}</span>
            </Button>
          </div>
        </div>

        {videos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 rounded-xl border border-dashed bg-surface/50 text-muted-foreground">
            <Film className="size-12 shrink-0 opacity-50" />
            <p className="mt-3 text-small">{t("noVideos")}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {videos.map((video) => (
              <div
                key={video.id}
                className="flex items-center gap-2 rounded-xl border p-4 sm:p-5 transition-colors hover:bg-muted/40 cursor-pointer"
                onClick={() => {
                  setEditingId(video.id);
                  setEditingTitle(video.title);
                  setEditingDescription(video.description ?? "");
                  setEditingPosition(String(video.position));
                }}
              >
                <div className="flex items-center gap-2">
                  <Film className="size-6 text-primary" />
                  <span className="text-small font-semibold text-foreground">
                    {video.position + 1}. {video.title}
                  </span>
                </div>
                <div className="flex-1">
                  <p className="text-small text-muted-foreground">
                    {video.videoStoragePath || "Sin ruta de video"}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {video.videoMimeType || "—"} &bull;
                    {video.durationSeconds
                      ? `${Math.floor(video.durationSeconds / 60)}:${String(
                          video.durationSeconds % 60,
                        ).padStart(2, "0")}`
                      : "—"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingId(video.id)}
                  >
                    {t("edit")}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive-outline"
                    size="sm"
                    onClick={() => deleteVideo(video.id)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {editingId && (
          <div className="rounded-xl border border-border bg-background p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-body font-semibold text-foreground">
                {t("editVideo")}
              </h3>
              <Button type="button" variant="outline" size="sm" onClick={() => setEditingId(null)}>
                {t("cancel")}
              </Button>
            </div>
            <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-title">{t("form.titleLabel")}</Label>
                <Input
                  id="edit-title"
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-description">{t("form.descriptionLabel")}</Label>
                <Textarea
                  id="edit-description"
                  value={editingDescription}
                  onChange={(e) => setEditingDescription(e.target.value)}
                  rows={3}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-position">{t("form.orderLabel")}</Label>
                <Input
                  id="edit-position"
                  type="number"
                  value={editingPosition}
                  onChange={(e) => setEditingPosition(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditingId(null)}>
                  {t("cancel")}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  onClick={() => updateVideo(editingId!)}
                  disabled={saving}
                >
                  {saving ? (
                    <LoaderCircle className="animate-spin" />
                  ) : (
                    <Save aria-hidden="true" />
                  )}
                  <span>{t("save")}</span>
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export { AdminLessonVideos };
