"use client";

import * as React from "react";
import {
  CheckCircle2,
  CircleAlert,
  CloudUpload,
  Film,
  ImageIcon,
  LoaderCircle,
  RotateCcw,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useRouter } from "@/i18n/navigation";
import { formatBytes } from "@/lib/format";
import { compressVideoToMaxSize } from "@/lib/video-compress";
import { cn } from "@/lib/utils";

type MediaKind = "video" | "thumbnail";
type UploadStatus =
  "idle" | "selected" | "uploading" | "processing" | "success" | "error" | "cancelled";

const UPLOAD_ERROR_KEYS = {
  empty: "errors.empty",
  tooLarge: "errors.tooLarge",
  unsupportedType: "errors.unsupportedType",
  invalidContent: "errors.invalidContent",
  invalidUpload: "errors.invalidUpload",
  uploadFailed: "errors.uploadFailed",
  verificationFailed: "errors.verificationFailed",
  commitFailed: "errors.commitFailed",
  storageUnavailable: "errors.storageUnavailable",
  unauthorized: "errors.unauthorized",
  forbidden: "errors.forbidden",
  network: "errors.network",
  unexpected: "errors.unexpected",
} as const;

type UploadErrorCode = keyof typeof UPLOAD_ERROR_KEYS;
type PreviewErrorKey =
  | "errors.previewEmpty"
  | "errors.previewUnsupported"
  | "errors.previewTooLarge"
  | "errors.imageUnsupported"
  | "errors.imageTooLarge";
type UploadErrorKey = (typeof UPLOAD_ERROR_KEYS)[UploadErrorCode] | PreviewErrorKey;
type UploadNoticeKey = "success" | "successReplaced" | "thumbnailSuccess" | "cancelled";

const STATUS_KEYS = {
  idle: "statusIdle",
  selected: "statusSelected",
  uploading: "statusUploading",
  processing: "statusProcessing",
  success: "statusSuccess",
  error: "statusError",
  cancelled: "statusCancelled",
} as const satisfies Record<UploadStatus, string>;

type AdminMediaUploaderProps = {
  kind: MediaKind;
  lessonId: string;
  hasCurrent: boolean;
  currentName?: string | null;
  currentSizeBytes?: number | null;
  currentPreviewUrl?: string | null;
  maxBytes: number;
};

function AdminMediaUploader({
  kind,
  lessonId,
  hasCurrent,
  currentName = null,
  currentSizeBytes = null,
  currentPreviewUrl = null,
  maxBytes,
}: AdminMediaUploaderProps) {
  const t = useTranslations("Admin.lessons.upload");
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const xhrRef = React.useRef<XMLHttpRequest | null>(null);
  const previewUrlRef = React.useRef<string | null>(null);

  const [dragOver, setDragOver] = React.useState(false);
  const [file, setFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<UploadStatus>(hasCurrent ? "idle" : "idle");
  const [progress, setProgress] = React.useState(0);
  const [errorKey, setErrorKey] = React.useState<UploadErrorKey | null>(null);
  const [errorParams, setErrorParams] = React.useState<Record<string, string> | undefined>(
    undefined,
  );
  const [noticeKey, setNoticeKey] = React.useState<UploadNoticeKey | null>(null);
  const [cleanupWarning, setCleanupWarning] = React.useState(false);

  const isVideo = kind === "video";
  const maxSizeLabel = formatBytes(maxBytes);
  const accept = isVideo
    ? "video/mp4,video/webm,.mp4,.webm"
    : "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp";

  React.useEffect(() => {
    return () => {
      xhrRef.current?.abort();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const clearPreview = React.useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
  }, []);

  const resetNotices = React.useCallback(() => {
    setErrorKey(null);
    setErrorParams(undefined);
    setNoticeKey(null);
    setCleanupWarning(false);
  }, []);

  const handleFile = React.useCallback(
    (candidate: File | null) => {
      resetNotices();
      if (!candidate) return;

      const lowerName = candidate.name.toLowerCase();
      const ext = lowerName.includes(".") ? lowerName.slice(lowerName.lastIndexOf(".") + 1) : "";
      const declared = (candidate.type || "").toLowerCase().split(";")[0]?.trim() ?? "";

      const fail = (key: UploadErrorKey, params?: Record<string, string>) => {
        clearPreview();
        setFile(null);
        setStatus("error");
        setProgress(0);
        setErrorKey(key);
        setErrorParams(params);
      };

      if (candidate.size <= 0) {
        fail(isVideo ? "errors.previewEmpty" : "errors.previewEmpty");
        return;
      }

      if (isVideo) {
        const allowedExt = ext === "mp4" || ext === "webm";
        const allowedMime =
          !declared ||
          declared === "application/octet-stream" ||
          declared === "video/mp4" ||
          declared === "video/webm";
        if (!allowedExt || !allowedMime) {
          fail("errors.previewUnsupported");
          return;
        }
        if (candidate.size > maxBytes) {
          fail("errors.previewTooLarge", { maxSize: maxSizeLabel });
          return;
        }
      } else {
        const allowedExt = ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp";
        const allowedMime =
          !declared ||
          declared === "application/octet-stream" ||
          declared === "image/png" ||
          declared === "image/jpeg" ||
          declared === "image/webp";
        if (!allowedExt || !allowedMime) {
          fail("errors.imageUnsupported");
          return;
        }
        if (candidate.size > maxBytes) {
          fail("errors.imageTooLarge", { maxSize: maxSizeLabel });
          return;
        }
      }

      clearPreview();
      const nextUrl = URL.createObjectURL(candidate);
      previewUrlRef.current = nextUrl;
      setPreviewUrl(nextUrl);
      setFile(candidate);
      setProgress(0);
      setStatus("selected");
    },
    [clearPreview, isVideo, maxBytes, maxSizeLabel, resetNotices],
  );

  const openPicker = () => {
    if (status === "uploading" || status === "processing") return;
    inputRef.current?.click();
  };

  const upload = async () => {
    if (!file || status === "uploading" || status === "processing") return;

    resetNotices();
    setStatus("uploading");
    setProgress(0);

    let fileToUpload = file;
    const TARGET_MAX_BYTES = 48 * 1024 * 1024;
    if (isVideo && file.size > TARGET_MAX_BYTES) {
      try {
        toast.info("Compressing video to fit under 50 MB...");
        fileToUpload = await compressVideoToMaxSize(file, TARGET_MAX_BYTES, (p) => {
          setProgress(p);
        });
        setProgress(0);
      } catch (err) {
        setStatus("error");
        toast.error(err instanceof Error ? err.message : "Video compression failed");
        return;
      }
    }

    const form = new FormData();
    form.append("file", fileToUpload, fileToUpload.name);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open(
      "POST",
      `/api/admin/lessons/${encodeURIComponent(lessonId)}/${isVideo ? "video" : "thumbnail"}`,
    );
    xhr.responseType = "text";

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
      if (percent >= 100) {
        // All bytes have reached the server; it is now verifying the container
        // and committing to the database.
        setProgress(100);
        setStatus("processing");
      } else {
        setProgress(Math.max(1, Math.min(99, percent)));
      }
    };

    xhr.onload = () => {
      xhrRef.current = null;
      let payload: { ok?: boolean; error?: string; replaced?: boolean; cleanupWarning?: boolean } =
        {};
      try {
        payload = JSON.parse(xhr.responseText || "{}");
      } catch {
        payload = {};
      }

      if (xhr.status >= 200 && xhr.status < 300 && payload.ok === true) {
        setProgress(100);
        setStatus("success");
        setNoticeKey(
          isVideo ? (payload.replaced ? "successReplaced" : "success") : "thumbnailSuccess",
        );
        setCleanupWarning(payload.cleanupWarning === true);
        toast.success(
          isVideo
            ? payload.replaced
              ? t("successReplaced")
              : t("success")
            : t("thumbnailSuccess"),
        );
        clearPreview();
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
        router.refresh();
        return;
      }

      // A raw 413 from infrastructure (e.g. nginx client_max_body_size) may
      // have no JSON body. Always surface "too large" for oversized uploads.
      let code: UploadErrorCode;
      if (xhr.status === 413) {
        code = "tooLarge";
      } else {
        code = (payload.error ?? "unexpected") as UploadErrorCode;
      }
      const key = UPLOAD_ERROR_KEYS[code] ?? UPLOAD_ERROR_KEYS.unexpected;
      setProgress(0);
      setStatus("error");
      setErrorKey(key);
    };

    xhr.onerror = () => {
      xhrRef.current = null;
      setProgress(0);
      setStatus("error");
      setErrorKey("errors.network");
    };

    xhr.onabort = () => {
      xhrRef.current = null;
      setProgress(0);
      setStatus("cancelled");
      setNoticeKey("cancelled");
      toast.message(t("cancelled"));
    };

    xhr.send(form);
  };

  const cancel = () => {
    xhrRef.current?.abort();
  };

  const clearSelection = () => {
    if (status === "uploading" || status === "processing") return;
    resetNotices();
    clearPreview();
    setFile(null);
    setProgress(0);
    setStatus("idle");
    if (inputRef.current) inputRef.current.value = "";
  };

  const busy = status === "uploading" || status === "processing";
  const statusTone =
    status === "success"
      ? "success"
      : status === "error"
        ? "destructive"
        : status === "cancelled"
          ? "warning"
          : status === "uploading" || status === "processing"
            ? "secondary"
            : "outline";

  const [gdriveUrl, setGdriveUrl] = React.useState("");
  const [savingGdrive, setSavingGdrive] = React.useState(false);

  const handleSaveGdrive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gdriveUrl.trim()) return;
    setSavingGdrive(true);
    try {
      const res = await fetch(`/api/admin/lessons/${encodeURIComponent(lessonId)}/gdrive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: gdriveUrl.trim() }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        durationSeconds?: number | null;
      } | null;
      if (!res.ok) {
        throw new Error(data?.error || "Invalid Google Drive link");
      }
      toast.success(
        data?.durationSeconds
          ? `Google Drive video linked! Duration detected: ${Math.floor(data.durationSeconds / 60)}m ${data.durationSeconds % 60}s`
          : "Google Drive video linked!",
      );
      setGdriveUrl("");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save Google Drive link");
    } finally {
      setSavingGdrive(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Current stored object */}
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-4">
        <p className="text-caption font-semibold text-muted-foreground uppercase">
          {isVideo ? t("currentVideo") : t("currentThumbnail")}
        </p>
        {hasCurrent ? (
          <div className="flex flex-wrap items-center gap-3">
            {!isVideo && currentPreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentPreviewUrl}
                alt={t("currentThumbnail")}
                className="h-16 w-28 rounded-md border border-border object-cover"
              />
            ) : null}
            <div className="min-w-0">
              <p className="text-small font-semibold break-all text-foreground">
                {currentName || (isVideo ? t("currentVideo") : t("currentThumbnail"))}
              </p>
              {currentSizeBytes ? (
                <p className="text-caption text-muted-foreground">
                  {formatBytes(currentSizeBytes)}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="text-small text-muted-foreground">
            {isVideo ? t("noVideo") : t("noThumbnail")}
          </p>
        )}
      </div>

      {/* Google Drive link option for large videos (> 50 MB) */}
      {isVideo ? (
        <form
          onSubmit={(e) => void handleSaveGdrive(e)}
          className="flex flex-col gap-2 rounded-lg border border-border bg-background p-4"
        >
          <p className="text-caption font-semibold text-muted-foreground uppercase">
            Or paste Google Drive video link (for large videos)
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={gdriveUrl}
              onChange={(e) => setGdriveUrl(e.target.value)}
              placeholder="https://drive.google.com/file/d/.../view"
              className="flex-1 h-9 rounded-md border border-input bg-background px-3 text-sm"
              disabled={savingGdrive}
            />
            <Button type="submit" size="sm" disabled={savingGdrive || !gdriveUrl.trim()}>
              {savingGdrive ? "Saving..." : "Link Google Drive"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Make sure the Google Drive file is set to &quot;Anyone with the link can view&quot;. Students will watch it embedded without seeing the download link.
          </p>
        </form>
      ) : null}

      {/* Dropzone */}
      <div
        role="button"
        tabIndex={busy ? -1 : 0}
        aria-disabled={busy}
        onClick={openPicker}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openPicker();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          if (busy) return;
          const dropped = event.dataTransfer.files?.[0] ?? null;
          handleFile(dropped);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-5 py-8 text-center transition-colors",
          dragOver
            ? "border-primary bg-secondary/60"
            : "border-border bg-surface hover:border-primary/60 hover:bg-muted/40",
          busy && "cursor-not-allowed opacity-70",
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-full bg-secondary text-primary"
        >
          {isVideo ? <Film className="size-5" /> : <ImageIcon className="size-5" />}
        </span>
        <div>
          <p className="text-body font-semibold text-foreground">{t("dropzoneTitle")}</p>
          <p className="mt-1 text-caption text-muted-foreground">
            {isVideo
              ? t("videoFormats", { maxSize: maxSizeLabel })
              : t("thumbnailFormats", { maxSize: maxSizeLabel })}
          </p>
        </div>
        <div className="flex items-center gap-2 text-caption text-muted-foreground">
          <span>{t("dropzoneHint")}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={(event) => {
              event.stopPropagation();
              openPicker();
            }}
          >
            <CloudUpload aria-hidden="true" />
            <span>{t("browse")}</span>
          </Button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const selected = event.target.files?.[0] ?? null;
            handleFile(selected);
            // Allow re-selecting the same file after clearing/errors.
            if (!selected) event.target.value = "";
          }}
        />
      </div>

      {/* Selected file preview */}
      {file ? (
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-caption font-semibold text-muted-foreground uppercase">
                {t("selectedFile")}
              </p>
              <p className="mt-0.5 text-small font-semibold break-all text-foreground">
                {file.name}
              </p>
              <p className="text-caption text-muted-foreground">{formatBytes(file.size)}</p>
            </div>
            <Badge variant={statusTone}>{t(STATUS_KEYS[status])}</Badge>
          </div>

          {previewUrl ? (
            isVideo ? (
              <div className="mt-4 overflow-hidden rounded-lg border border-border bg-black">
                <video
                  key={previewUrl}
                  src={previewUrl}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={t("preview")}
                  className="aspect-video w-full"
                />
              </div>
            ) : (
              <div className="mt-4 overflow-hidden rounded-lg border border-border bg-background">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={t("imagePreview")}
                  className="max-h-56 w-full object-contain"
                />
              </div>
            )
          ) : null}

          {busy || status === "success" ? (
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2 text-caption font-semibold text-muted-foreground">
                <span>{t(STATUS_KEYS[status])}</span>
                <span>{t("percent", { percent: progress })}</span>
              </div>
              <Progress value={progress} aria-label={t(STATUS_KEYS[status])} className="mt-2" />
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {!busy ? (
              <Button type="button" onClick={upload} disabled={!file}>
                {status === "error" ? (
                  <RotateCcw aria-hidden="true" />
                ) : (
                  <Upload aria-hidden="true" />
                )}
                <span>{status === "error" ? t("retry") : t("upload")}</span>
              </Button>
            ) : null}
            {status === "uploading" ? (
              <Button type="button" variant="outline" onClick={cancel}>
                <XCircle aria-hidden="true" />
                <span>{t("cancel")}</span>
              </Button>
            ) : null}
            {!busy ? (
              <Button type="button" variant="ghost" onClick={clearSelection}>
                <Trash2 aria-hidden="true" />
                <span>{t("clear")}</span>
              </Button>
            ) : null}
            {status === "processing" ? (
              <span className="inline-flex items-center gap-2 text-caption text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                <span>{t("processing")}</span>
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Success / status notices */}
      {noticeKey === "success" ||
      noticeKey === "successReplaced" ||
      noticeKey === "thumbnailSuccess" ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-success/30 bg-success-soft p-3 text-small text-success"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <span>{t(noticeKey)}</span>
            {cleanupWarning ? <span>{t("cleanupWarning")}</span> : null}
          </div>
        </div>
      ) : null}

      {noticeKey === "cancelled" ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft p-3 text-small text-warning"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t("cancelled")}</span>
        </div>
      ) : null}

      {errorKey ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-soft p-3 text-small text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t(errorKey, errorParams)}</span>
        </div>
      ) : null}
    </div>
  );
}

export { AdminMediaUploader };
export type { MediaKind };
