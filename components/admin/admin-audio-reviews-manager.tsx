"use client";

import * as React from "react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { unstable_rethrow } from "next/navigation";

import { useRouter } from "@/i18n/navigation";
import {
  createAudioReviewAction,
  deleteAudioReviewAction,
  setAudioReviewPublishedAction,
  updateAudioReviewAction,
} from "@/app/actions/audio-reviews";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  CheckCircle2,
  CloudUpload,
  CircleAlert,
  FileAudio,
  LoaderCircle,
  Mic,
  Pause,
  Play,
  Plus,
  Pencil,
  RefreshCcw,
  Search,
  Save,
  Trash2,
  XCircle,
} from "lucide-react";
import { formatBytes, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

type AdminAudioReview = {
  id: string;
  name: string;
  nationality: string;
  countryCode: string;
  permitType: string;
  audioUrl: string | null;
  audioStoragePath: string;
  audioMimeType: string;
  audioSizeBytes: number;
  audioOriginalName: string | null;
  durationSeconds: number;
  transcript: string | null;
  cardTheme: string | null;
  isPublished: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
};

type FormState = {
  id: string;
  name: string;
  nationality: string;
  countryCode: string;
  permitType: string;
  transcript: string;
  isPublished: boolean;
  displayOrder: number;
  cardTheme: string | null;
  durationSeconds: number;
  audioStoragePath: string;
  audioMimeType: string;
  audioSizeBytes: number;
  audioOriginalName: string | null;
};

const EMPTY_FORM: FormState = {
  id: "",
  name: "",
  nationality: "",
  countryCode: "MA",
  permitType: "B",
  transcript: "",
  isPublished: true,
  displayOrder: 0,
  cardTheme: null,
  durationSeconds: 0,
  audioStoragePath: "",
  audioMimeType: "",
  audioSizeBytes: 0,
  audioOriginalName: null,
};

const PERMIT_TYPES: ReadonlyArray<string> = ["A", "A1", "B", "C", "D", "EB", "EC"];

const CARD_THEMES: ReadonlyArray<{ value: string; labelKey: string }> = [
  { value: "primary", labelKey: "cardTheme.primary" },
  { value: "accent", labelKey: "cardTheme.accent" },
  { value: "secondary", labelKey: "cardTheme.secondary" },
];

const COUNTRIES: ReadonlyArray<{ code: string; labelKey: string }> = [
  { code: "MA", labelKey: "countriesMa" },
  { code: "ES", labelKey: "countriesEs" },
  { code: "FR", labelKey: "countriesFr" },
  { code: "DZ", labelKey: "countriesDz" },
  { code: "TN", labelKey: "countriesTn" },
  { code: "EG", labelKey: "countriesEg" },
  { code: "SA", labelKey: "countriesSa" },
  { code: "AE", labelKey: "countriesAe" },
  { code: "QA", labelKey: "countriesQa" },
  { code: "KW", labelKey: "countriesKw" },
  { code: "OM", labelKey: "countriesOm" },
  { code: "BH", labelKey: "countriesBh" },
  { code: "JO", labelKey: "countriesJo" },
  { code: "LB", labelKey: "countriesLb" },
  { code: "PS", labelKey: "countriesPs" },
  { code: "TR", labelKey: "countriesTr" },
  { code: "DE", labelKey: "countriesDe" },
  { code: "IT", labelKey: "countriesIt" },
  { code: "NL", labelKey: "countriesNl" },
  { code: "BE", labelKey: "countriesBe" },
  { code: "CH", labelKey: "countriesCh" },
  { code: "US", labelKey: "countriesUs" },
  { code: "CA", labelKey: "countriesCa" },
  { code: "GB", labelKey: "countriesGb" },
  { code: "BR", labelKey: "countriesBr" },
  { code: "MX", labelKey: "countriesMx" },
];

const MAX_BYTES = 20 * 1024 * 1024;

function countryFlag(code: string) {
  return code
    .toUpperCase()
    .split("")
    .map((char) => String.fromCodePoint(0x1f1e6 + char.charCodeAt(0) - 0x0041))
    .join("");
}

function actionErrorKey(code: string) {
  if (code === "unauthorized") return "form.errors.unauthorized";
  if (code === "notFound") return "form.errors.notFound";
  if (code === "validation") return "form.errors.validation";
  return "form.errors.unexpected";
}

function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    const cleanup = () => {
      URL.revokeObjectURL(url);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("error", onError);
    };
    const onMeta = () => {
      resolve(Math.max(0, Math.floor(audio.duration || 0)));
      cleanup();
    };
    const onError = () => {
      resolve(0);
      cleanup();
    };
    audio.addEventListener("loadedmetadata", onMeta, { once: true });
    audio.addEventListener("error", onError, { once: true });
    audio.src = url;
    audio.preload = "metadata";
    setTimeout(() => {
      resolve(0);
      cleanup();
    }, 15000);
  });
}

export default function AdminAudioReviewsManager({ locale, items }: { locale: string; items: AdminAudioReview[] }) {
  const t = useTranslations("Admin.audioReviews");
  const commonT = useTranslations("Common");
  const router = useRouter();
  const T = (key: string) => t(key as never);
  const CT = (key: string) => commonT(key as never);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminAudioReview | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<"idle" | "selected" | "uploading" | "success" | "error">("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [paused, setPaused] = useState(true);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AdminAudioReview | null>(null);
  const [deleting, setDeleting] = useState(false);

  const maxBytesLabel = formatBytes(MAX_BYTES);

  React.useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
    };
  }, []);

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === "published" && !item.isPublished) return false;
      if (statusFilter === "draft" && item.isPublished) return false;
      if (!needle) return true;
      return [item.name, item.nationality, item.permitType, item.transcript ?? ""]
        .some((value) => value.toLowerCase().includes(needle));
    });
  }, [items, query, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setUploadFile(null);
    setUploadPreviewUrl(null);
    setUploadStatus("idle");
    setUploadError(null);
    setUploadProgress(0);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (item: AdminAudioReview) => {
    setEditing(item);
    setForm({
      id: item.id,
      name: item.name,
      nationality: item.nationality,
      countryCode: item.countryCode,
      permitType: item.permitType,
      transcript: item.transcript ?? "",
      isPublished: item.isPublished,
      displayOrder: item.displayOrder,
      cardTheme: item.cardTheme,
      durationSeconds: item.durationSeconds,
      audioStoragePath: item.audioStoragePath,
      audioMimeType: "",
      audioSizeBytes: 0,
      audioOriginalName: item.audioOriginalName ?? null,
    });
    setUploadFile(null);
    setUploadPreviewUrl(item.audioUrl ?? null);
    setUploadStatus(item.audioUrl ? "success" : "idle");
    setUploadError(null);
    setUploadProgress(0);
    setFormError(null);
    setFormOpen(true);
  };

  const handleFormOpenChange = (open: boolean) => {
    if (saving) return;
    setFormOpen(open);
  };

  const handleFile = (candidate: File | null) => {
    setUploadError(null);
    if (!candidate) return;
    const lowerName = candidate.name.toLowerCase();
    const ext = lowerName.includes(".") ? lowerName.slice(lowerName.lastIndexOf(".") + 1) : "";
    const allowed = new Set(["mp3", "wav", "m4a", "ogg", "webm"]);
    if (!allowed.has(ext)) {
      setUploadError(T("errors.unsupportedType"));
      return;
    }
    if (candidate.size <= 0) {
      setUploadError(T("errors.empty"));
      return;
    }
    if (candidate.size > MAX_BYTES) {
      setUploadError(T("errors.tooLarge"));
      return;
    }
    setUploadFile(candidate);
    setUploadPreviewUrl(URL.createObjectURL(candidate));
    setUploadStatus("selected");
    readAudioDuration(candidate).then((seconds) => {
      setForm((current: FormState) => ({ ...current, durationSeconds: seconds }));
    });
  };

  const openPicker = () => {
    fileInputRef.current?.click();
  };

  const startUpload = async () => {
    if (!uploadFile || uploadStatus === "uploading") return;
    setUploadError(null);
    setUploadStatus("uploading");
    setUploadProgress(0);

    const formData = new FormData();
    formData.append("file", uploadFile, uploadFile.name);

    try {
      const response = await fetch("/api/admin/audio-reviews/upload", {
        method: "POST",
        body: formData,
      });
      let payload: {
        ok?: boolean;
        id?: string;
        path?: string;
        mimeType?: string;
        sizeBytes?: number;
        originalName?: string;
        error?: string;
      } = {};
      try {
        payload = (await response.json()) ?? {};
      } catch {
        payload = {};
      }
      if (response.ok && payload.ok && payload.path) {
        setUploadStatus("success");
        setUploadProgress(100);
        setForm((current: FormState) => ({
          ...current,
          audioStoragePath: payload.path ?? "",
          audioMimeType: payload.mimeType ?? "",
          audioSizeBytes: payload.sizeBytes ?? 0,
          audioOriginalName: payload.originalName ?? null,
        }));
        toast.success(t("form.success"));
        return;
      }
      setUploadStatus("error");
      setUploadError(
        payload.error ? T(actionErrorKey(payload.error) as never) : T("form.errors.uploadFailed"),
      );
    } catch {
      setUploadStatus("error");
      setUploadError(T("form.errors.network"));
    }
  };

  const cancelUpload = () => {
    setUploadStatus("idle");
    setUploadFile(null);
    if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
    setUploadPreviewUrl(null);
    setUploadError(null);
    setUploadProgress(0);
    setForm((current: FormState) => ({
      ...current,
      audioStoragePath: editing ? editing.audioStoragePath : "",
      audioMimeType: "",
      audioSizeBytes: 0,
      audioOriginalName: null,
    }));
  };

  const clearAudio = () => {
    setUploadFile(null);
    if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
    setUploadPreviewUrl(null);
    setUploadStatus("idle");
    setUploadError(null);
    setUploadProgress(0);
    setForm((current: FormState) => ({
      ...current,
      audioStoragePath: editing ? editing.audioStoragePath : "",
      audioMimeType: "",
      audioSizeBytes: 0,
      audioOriginalName: null,
    }));
  };

  const submitForm = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const name = form.name.trim();
    const nationality = form.nationality.trim();
    if (!name || !nationality || !form.countryCode || !form.permitType) {
      setFormError(T("errors.validation"));
      return;
    }
    if (!form.audioStoragePath) {
      setFormError(t("form.errors.audioRequired"));
      return;
    }

    setSaving(true);
    void (async () => {
      try {
        const result = editing
          ? await updateAudioReviewAction(editing.id, {
              name,
              nationality,
              countryCode: form.countryCode,
              permitType: form.permitType,
              transcript: form.transcript.trim() || null,
              isPublished: form.isPublished,
              displayOrder: form.displayOrder,
              durationSeconds: form.durationSeconds,
              audioStoragePath: form.audioStoragePath,
              audioMimeType: form.audioMimeType,
              audioSizeBytes: form.audioSizeBytes,
              audioOriginalName: form.audioOriginalName,
              cardTheme: form.cardTheme,
            })
          : await createAudioReviewAction({
              name,
              nationality,
              countryCode: form.countryCode,
              permitType: form.permitType,
              transcript: form.transcript.trim() || null,
              isPublished: form.isPublished,
              displayOrder: form.displayOrder,
              durationSeconds: form.durationSeconds,
              audioStoragePath: form.audioStoragePath,
              audioMimeType: form.audioMimeType,
              audioSizeBytes: form.audioSizeBytes,
              audioOriginalName: form.audioOriginalName,
              cardTheme: form.cardTheme,
            });
        if (!result.ok) {
          setFormError(T(actionErrorKey(result.error)));
          return;
        }
        toast.success(editing ? CT("saved") : t("form.created"));
        setFormOpen(false);
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setFormError(T("errors.unexpected"));
      } finally {
        setSaving(false);
      }
    })();
  };

  const togglePublished = async (item: AdminAudioReview) => {
    const result = await setAudioReviewPublishedAction(item.id, !item.isPublished);
    if (!result.ok) {
      toast.error(T(actionErrorKey(result.error) as never));
      return;
    }
    toast.success(CT("saved"));
    router.refresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteAudioReviewAction(deleteTarget.id);
      if (!result.ok) {
        toast.error(T(actionErrorKey(result.error) as never));
        return;
      }
      toast.success(t("deleteSuccess"));
      setDeleteTarget(null);
      router.refresh();
    } catch (error) {
      unstable_rethrow(error);
      toast.error(T("errors.unexpected"));
    } finally {
      setDeleting(false);
    }
  };

  const formatLocaleDate = (value: string) => {
    return new Date(value).toLocaleDateString(locale === "ar" ? "ar" : locale === "fr" ? "fr" : "es", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const hasFilters = Boolean(query.trim() || statusFilter !== "all");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={openCreate}>
          <Plus aria-hidden={true} />
          <span>{t("createButton")}</span>
        </Button>
      </div>

      <Card className="p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] md:items-end">
          <div className="flex flex-col gap-2">
            <Label htmlFor="audio-review-search">{t("searchLabel")}</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden={true}
              />
              <Input
                id="audio-review-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("searchPlaceholder")}
                className="ps-10"
                maxLength={120}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="audio-review-status">{t("columns.status")}</Label>
            <select
              id="audio-review-status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as "all" | "published" | "draft")}
              className="h-11 w-full rounded-md border border-input bg-surface px-3 text-body text-foreground focus-visible:outline-none"
            >
              <option value="all">{commonT("home")}</option>
              <option value="published">{t("publication.published")}</option>
              <option value="draft">{t("publication.draft")}</option>
            </select>
          </div>
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
              }}
            >
              {commonT("cancel")}
            </Button>
          ) : null}
        </div>
        <p className="mt-3 flex items-center gap-2 text-caption text-muted-foreground" role="status">
          <FileAudio className="size-4 shrink-0" aria-hidden={true} />
          <span>
            {hasFilters
              ? t("resultsFiltered", { count: filtered.length })
              : t("resultsCount", { count: items.length })}
          </span>
        </p>
      </Card>

      {items.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 p-8 text-center sm:p-10">
          <span
            aria-hidden={true}
            className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary"
          >
            <Mic className="size-5" aria-hidden={true} />
          </span>
          <h2 className="text-h3 font-semibold text-foreground">{t("empty")}</h2>
          <p className="max-w-md text-small text-muted-foreground">{t("emptyBody")}</p>
          <Button type="button" onClick={openCreate}>
            <Plus aria-hidden={true} />
            <span>{t("createButton")}</span>
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <CircleAlert className="size-6 text-muted-foreground" aria-hidden={true} />
          <p className="text-small text-muted-foreground">{t("emptyFiltered")}</p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t("columns.review")}</TableHead>
                <TableHead scope="col">{t("columns.nationality")}</TableHead>
                <TableHead scope="col">{t("columns.permit")}</TableHead>
                <TableHead scope="col">{t("columns.audio")}</TableHead>
                <TableHead scope="col">{t("columns.transcript")}</TableHead>
                <TableHead scope="col">{t("columns.order")}</TableHead>
                <TableHead scope="col">{t("columns.status")}</TableHead>
                <TableHead scope="col" className="text-end">
                  {t("columns.created")}
                </TableHead>
                <TableHead scope="col" className="text-end">
                  {t("columns.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="align-top">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden={true}
                        className="size-7 shrink-0 rounded-full bg-secondary flex items-center justify-center font-latin text-caption font-semibold text-primary-foreground"
                      >
                        {item.name.trim().charAt(0)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-small font-semibold text-foreground truncate" title={item.name}>
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-caption text-muted-foreground leading-none truncate" dir="auto">
                          <span aria-hidden={true}>{countryFlag(item.countryCode)}</span>{" "}
                          <span aria-label={item.nationality}>{item.nationality}</span>
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant="secondary" className="whitespace-nowrap">
                      {t("permitLabel")} {item.permitType}
                    </Badge>
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (playingId === item.id && !paused) {
                            setPaused(true);
                            audioRef.current?.pause();
                            return;
                          }
                          setPlayingId(item.id);
                          setPaused(false);
                          const el = audioRef.current ?? new Audio();
                          audioRef.current = el;
                          el.src = item.audioUrl ?? "";
                          el.play().catch(() => setPaused(true));
                        }}
                        disabled={!item.audioUrl}
                        aria-label={playingId === item.id ? commonT("pause") : commonT("play")}
                        className="size-8 shrink-0 rounded-md border border-border flex items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-50"
                      >
                        {playingId === item.id ? (
                          <Pause className="size-3.5" aria-hidden={true} />
                        ) : (
                          <Play className="size-3.5" aria-hidden={true} />
                        )}
                      </button>
                      <span className="text-caption text-muted-foreground font-latin whitespace-nowrap">
                        {formatDuration(item.durationSeconds)}
                      </span>
                    </div>
                    <p className="mt-1 text-caption text-muted-foreground font-latin" title={item.audioOriginalName ?? ""}>
                      {item.audioOriginalName ?? t("form.noAudio")}
                    </p>
                  </TableCell>
                  <TableCell className="align-top">
                    <p className="text-small text-foreground" dir="auto">
                      {item.transcript ?? <span className="text-muted-foreground">—</span>}
                    </p>
                  </TableCell>
                  <TableCell className="align-top text-caption text-muted-foreground font-latin whitespace-nowrap">
                    {item.displayOrder}
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant={item.isPublished ? "success" : "outline"}>
                      {item.isPublished ? t("publication.published") : t("publication.draft")}
                    </Badge>
                  </TableCell>
                  <TableCell className="align-top text-caption whitespace-nowrap text-muted-foreground">
                    {formatLocaleDate(item.createdAt)}
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button type="button" size="sm" variant="outline" onClick={() => openEdit(item)}>
                        <Pencil className="size-3.5" aria-hidden={true} />
                        <span>{CT("edit")}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 className="size-3.5" aria-hidden={true} />
                        <span>{CT("delete")}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => togglePublished(item)}
                        disabled={deleting}
                      >
                        {item.isPublished ? t("publication.unpublish") : t("publication.publish")}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={formOpen} onOpenChange={handleFormOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? t("form.editTitle") : t("form.createTitle")}</DialogTitle>
            <DialogDescription>{editing ? t("form.editDescription") : t("form.createDescription")}</DialogDescription>
          </DialogHeader>

          <form onSubmit={submitForm} noValidate className="flex flex-col gap-4">
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-destructive-border bg-destructive-soft p-3.5 text-small text-destructive"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden={true} />
                <p className="font-medium">{formError}</p>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="ar-name">{t("form.nameLabel")}</Label>
                <Input
                  id="ar-name"
                  value={form.name}
                  onChange={(event) => setForm((current: FormState) => ({ ...current, name: event.target.value }))}
                  placeholder={t("form.namePlaceholder")}
                  maxLength={160}
                  required
                  disabled={saving}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="ar-nationality">{t("form.nationalityLabel")}</Label>
                <Select
                  onValueChange={(value) => {
                    const country = COUNTRIES.find((c) => c.code === value);
                    setForm((current: FormState) => ({
                      ...current,
                      countryCode: value,
                      nationality: country ? T(country.labelKey) : "",
                    }));
                  }}
                >
                  <SelectTrigger id="ar-nationality" className="w-full">
                    <SelectValue placeholder={t("form.countryCodeLabel")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>{t("form.countryCodeLabel")}</SelectLabel>
                      {COUNTRIES.map((country) => (
                        <SelectItem key={country.code} value={country.code}>
                          <div className="flex items-center gap-2">
                            <span>{countryFlag(country.code)}</span>
                            <span>{T(country.labelKey)}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <input
                  id="ar-nationality-hidden"
                  type="hidden"
                  value={form.countryCode}
                  readOnly
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="ar-permit">{t("form.permitTypeLabel")}</Label>
                <Select
                  onValueChange={(value) => setForm((current: FormState) => ({ ...current, permitType: value }))}
                >
                  <SelectTrigger id="ar-permit" className="w-full">
                    <SelectValue placeholder={t("form.permitTypeLabel")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>{t("form.permitTypeLabel")}</SelectLabel>
                      {PERMIT_TYPES.map((permit) => (
                        <SelectItem key={permit} value={permit}>
                          {t("permitLabel")} {permit}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <p className="mt-1 text-caption text-muted-foreground">{t("form.permitHint")}</p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="ar-theme">{T("form.cardThemeLabel")}</Label>
                <Select
                  onValueChange={(value) => setForm((current: FormState) => ({ ...current, cardTheme: value }))}
                >
                  <SelectTrigger id="ar-theme" className="w-full">
                    <SelectValue placeholder={T("form.cardThemeLabel")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>{T("form.cardThemeLabel")}</SelectLabel>
                      {CARD_THEMES.map((theme) => (
                        <SelectItem key={theme.value} value={theme.value}>
                          {T(theme.labelKey)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="ar-transcript">{t("form.transcriptLabel")}</Label>
              <Textarea
                id="ar-transcript"
                value={form.transcript}
                onChange={(event) => setForm((current: FormState) => ({ ...current, transcript: event.target.value }))}
                placeholder={t("form.transcriptPlaceholder")}
                maxLength={500}
                rows={2}
                disabled={saving}
                dir="auto"
              />
              <p className="text-caption text-muted-foreground">{t("form.transcriptOptional")}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label>{t("form.publicationLabel")}</Label>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    onClick={() => setForm((current: FormState) => ({ ...current, isPublished: true }))}
                    variant={form.isPublished ? "default" : "outline"}
                    size="sm"
                    disabled={saving}
                  >
                    {t("publication.published")}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setForm((current: FormState) => ({ ...current, isPublished: false }))}
                    variant={!form.isPublished ? "default" : "outline"}
                    size="sm"
                    disabled={saving}
                  >
                    {t("publication.draft")}
                  </Button>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="ar-order">{t("form.displayOrderLabel")}</Label>
                <Input
                  id="ar-order"
                  type="number"
                  min="0"
                  value={String(form.displayOrder)}
                  onChange={(event) => {
                    const parsed = Number(event.target.value);
                    setForm((current: FormState) => ({
                      ...current,
                      displayOrder: Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : current.displayOrder,
                    }));
                  }}
                  disabled={saving}
                />
                <p className="text-caption text-muted-foreground">{t("form.displayOrderHint")}</p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label>{t("form.audioLabel")}</Label>
              <p className="text-caption text-muted-foreground">{t("form.audioHint", { maxSize: maxBytesLabel })}</p>
              <div
                role="button"
                tabIndex={uploadStatus === "uploading" ? -1 : 0}
                aria-disabled={uploadStatus === "uploading"}
                onClick={openPicker}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openPicker();
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (uploadStatus === "uploading") return;
                  handleFile(event.dataTransfer.files?.[0] ?? null);
                }}
                className={cn(
                  "flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-5 py-6 text-center transition-colors",
                  uploadStatus === "uploading"
                    ? "border-primary bg-secondary/60 cursor-not-allowed opacity-70"
                    : "border-border bg-surface hover:border-primary/60 hover:bg-muted/40"
                )}
              >
                <span
                  aria-hidden={true}
                  className="flex size-11 items-center justify-center rounded-full bg-secondary text-primary"
                >
                  <Mic className="size-5" aria-hidden={true} />
                </span>
                <div>
                  <p className="text-body font-semibold text-foreground">{t("upload.dropzoneTitle")}</p>
                  <p className="mt-1 text-caption text-muted-foreground">
                    {t("upload.audioFormats", { maxSize: maxBytesLabel })}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-caption text-muted-foreground">
                  <span>{t("upload.dropzoneHint")}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadStatus === "uploading"}
                    onClick={(event) => {
                      event.stopPropagation();
                      openPicker();
                    }}
                  >
                    <CloudUpload aria-hidden={true} />
                    <span>{t("upload.browse")}</span>
                  </Button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/webm,.mp3,.wav,.m4a,.ogg,.webm"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(event) => {
                    handleFile(event.target.files?.[0] ?? null);
                    if (!event.target.files?.[0]) event.target.value = "";
                  }}
                />
              </div>

              {uploadFile ? (
                <div className="rounded-xl border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-caption font-semibold text-muted-foreground uppercase">
                        {t("form.selectedFile")}
                      </p>
                      <p className="mt-0.5 text-small font-semibold break-all text-foreground" title={uploadFile.name}>
                        {uploadFile.name}
                      </p>
                      <p className="text-caption text-muted-foreground">{formatBytes(uploadFile.size)}</p>
                    </div>
                    <Badge
                      variant={
                        uploadStatus === "success"
                          ? "success"
                          : uploadStatus === "error"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {T(`upload.status${uploadStatus.charAt(0).toUpperCase() + uploadStatus.slice(1)}`)}
                    </Badge>
                  </div>
                  {uploadPreviewUrl ? (
                    <audio
                      src={uploadPreviewUrl}
                      controls
                      playsInline
                      className="mt-3 w-full"
                      aria-label={t("form.preview")}
                    />
                  ) : null}
                  {(uploadProgress > 0 || uploadStatus === "uploading") && (
                    <div className="mt-4">
                      <div className="flex items-center justify-between gap-2 text-caption font-semibold text-muted-foreground">
                        <span>{T(`upload.status${uploadStatus.charAt(0).toUpperCase() + uploadStatus.slice(1)}`)}</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <Progress value={uploadProgress} aria-label={t("upload.statusUploading")} className="mt-2" />
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {uploadStatus !== "uploading" ? (
                      <Button type="button" onClick={startUpload} disabled={!uploadFile}>
                        {uploadStatus === "error" ? (
                          <RefreshCcw aria-hidden={true} />
                        ) : (
                          <CloudUpload aria-hidden={true} />
                        )}
                        <span>{uploadStatus === "error" ? t("upload.retry") : t("upload.upload")}</span>
                      </Button>
                    ) : null}
                    {uploadStatus === "uploading" ? (
                      <Button type="button" variant="outline" onClick={cancelUpload}>
                        <XCircle aria-hidden={true} />
                        <span>{t("upload.cancel")}</span>
                      </Button>
                    ) : null}
                    {uploadStatus !== "uploading" ? (
                      <Button type="button" variant="ghost" onClick={clearAudio}>
                        <Trash2 aria-hidden={true} />
                        <span>{t("upload.clear")}</span>
                      </Button>
                    ) : null}
                  </div>
                  {uploadError ? (
                    <div
                      role="alert"
                      className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-soft p-3 text-small text-destructive"
                    >
                      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden={true} />
                      <span>{uploadError}</span>
                    </div>
                  ) : null}
                  {uploadStatus === "success" ? (
                    <div
                      role="status"
                      className="mt-3 flex items-start gap-2 rounded-lg border border-success/30 bg-success-soft p-3 text-small text-success"
                    >
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden={true} />
                      <span>{t("form.success")}</span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
                {commonT("cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden={true} />
                ) : editing ? (
                  <Save aria-hidden={true} />
                ) : (
                  <Plus aria-hidden={true} />
                )}
                <span>{saving ? CT("saving") : editing ? CT("save") : CT("create")}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteConfirmDescription")}
              {deleteTarget ? (
                <span className="mt-2 block font-semibold text-foreground" dir="ltr">
                  {deleteTarget.name}
                </span>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{commonT("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              asChild
              className={cn("bg-destructive text-destructive-foreground hover:bg-destructive/90")}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              <button type="button" disabled={deleting}>
                {deleting ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden={true} />
                ) : (
                  <Trash2 className="size-4" aria-hidden={true} />
                )}
                <span>{deleting ? CT("deleting") : CT("delete")}</span>
              </button>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
