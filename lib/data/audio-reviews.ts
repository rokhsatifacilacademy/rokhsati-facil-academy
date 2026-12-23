import "server-only";

import { randomUUID } from "node:crypto";

import { getActiveAdmin } from "@/lib/auth/guards";
import { AUDIT_ACTIONS, writeAuditLog } from "@/lib/data/audit";
import {
  getServiceClient,
  isSafeRecordId,
  throwIfError,
  toIsoRequired,
} from "@/lib/supabase/data";
import type { MutationResult } from "@/lib/data/academy";
import {
  AUDIO_REVIEW_MIME_TYPES,
  createSignedAudioReviewUrl,
  deleteStorageObjects,
} from "@/lib/supabase/storage";

export type CardTheme = "primary" | "accent" | "secondary";
export type PermitType = "A" | "A1" | "B" | "C" | "D" | "EB" | "EC";

export type AudioReview = {
  id: string;
  name: string;
  nationality: string;
  countryCode: string;
  permitType: PermitType;
  audioUrl: string;
  durationSeconds: number;
  transcript: string | null;
  cardTheme: CardTheme | null;
  isPublished: boolean;
  displayOrder: number;
  createdAt: string;
};

export type AdminAudioReview = AudioReview & {
  audioStoragePath: string;
  audioMimeType: string;
  audioSizeBytes: number;
  audioOriginalName: string | null;
  updatedAt: string;
  signedUrl: string | null;
};

export type AudioReviewInput = {
  name: string;
  nationality: string;
  countryCode: string;
  permitType: string;
  transcript?: string | null;
  isPublished: boolean;
  displayOrder: number;
  durationSeconds: number;
  audioStoragePath: string;
  audioMimeType: string;
  audioSizeBytes: number;
  audioOriginalName: string | null;
  cardTheme?: CardTheme | null;
};

const MAX_NAME = 160;
const MAX_NATIONALITY = 80;
const MAX_TRANSCRIPT = 500;
const MAX_DISPLAY_ORDER = 10_000;
const MAX_DURATION_SECONDS = 24 * 60 * 60;
const PERMIT_TYPES: ReadonlySet<PermitType> = new Set(["A", "A1", "B", "C", "D", "EB", "EC"]);
const CARD_THEMES: ReadonlySet<CardTheme> = new Set(["primary", "accent", "secondary"]);

function cleanText(value: unknown, max: number): string {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max)
    : "";
}

function integerValue(value: unknown, min: number, max: number): number | null {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value >= min && value <= max ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed >= min && parsed <= max) return parsed;
  }
  return null;
}

function validateAudioReview(input: AudioReviewInput) {
  const name = cleanText(input?.name, MAX_NAME);
  const nationality = cleanText(input?.nationality, MAX_NATIONALITY);
  const countryCode = cleanText(input?.countryCode, 4).toUpperCase();
  const permitType = (input?.permitType ?? "") as PermitType;
  const transcript = cleanText(input?.transcript, MAX_TRANSCRIPT) || null;
  const isPublished = input?.isPublished === true;
  const displayOrder = integerValue(input?.displayOrder, 0, MAX_DISPLAY_ORDER);
  const durationSeconds = integerValue(input?.durationSeconds, 0, MAX_DURATION_SECONDS);
  const audioStoragePath = cleanText(input?.audioStoragePath, 300);
  const audioMimeType = input?.audioMimeType;
  const audioSizeBytes = integerValue(input?.audioSizeBytes, 1, 200 * 1024 * 1024);
  const cardTheme = input?.cardTheme ?? null;

  if (!name || !nationality || countryCode.length !== 2 || !PERMIT_TYPES.has(permitType)) {
    return null;
  }
  if (displayOrder === null || durationSeconds === null) return null;
  if (!audioStoragePath || !(AUDIO_REVIEW_MIME_TYPES as readonly string[]).includes(audioMimeType ?? "")) {
    return null;
  }
  if (audioSizeBytes === null || (cardTheme !== null && !CARD_THEMES.has(cardTheme))) {
    return null;
  }

  return {
    name,
    nationality,
    countryCode,
    permitType,
    transcript,
    isPublished,
    displayOrder,
    durationSeconds,
    audioStoragePath,
    audioMimeType,
    audioSizeBytes,
    audioOriginalName: cleanText(input?.audioOriginalName, 200) || null,
    cardTheme,
  };
}

type AudioReviewRow = {
  id: string;
  name: string;
  nationality: string;
  country_code: string;
  permit_type: PermitType;
  audio_storage_path: string;
  audio_mime_type: string;
  audio_size_bytes: number;
  audio_original_name: string | null;
  duration_seconds: number;
  transcript: string | null;
  card_theme: CardTheme | null;
  is_published: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
};

function mapReview(row: AudioReviewRow, signedUrl: string | null): AdminAudioReview {
  return {
    id: row.id,
    name: row.name,
    nationality: row.nationality,
    countryCode: row.country_code,
    permitType: row.permit_type,
    audioUrl: signedUrl ?? "",
    audioStoragePath: row.audio_storage_path,
    audioMimeType: row.audio_mime_type,
    audioSizeBytes: row.audio_size_bytes,
    audioOriginalName: row.audio_original_name,
    durationSeconds: Number(row.duration_seconds),
    transcript: row.transcript,
    cardTheme: row.card_theme,
    isPublished: row.is_published === true,
    displayOrder: Number(row.display_order),
    createdAt: toIsoRequired(row.created_at),
    updatedAt: toIsoRequired(row.updated_at),
    signedUrl,
  };
}

/** Published reviews only, ordered for the public carousel. */
export async function getPublishedAudioReviews(): Promise<AudioReview[]> {
  const client = getServiceClient();
  const { data, error } = await client
    .from("audio_reviews")
    .select(
      "id, name, nationality, country_code, permit_type, audio_storage_path, duration_seconds, transcript, card_theme, is_published, display_order, created_at",
    )
    .eq("is_published", true)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(100);
  throwIfError(error, "Failed to load published audio reviews");

  const rows = (data ?? []) as AudioReviewRow[];
  const signedUrls = await Promise.all(rows.map((row) => createSignedAudioReviewUrl(row.audio_storage_path)));

  return rows.map((row, index) => {
    const signed = signedUrls[index];
    return {
      id: row.id,
      name: row.name,
      nationality: row.nationality,
      countryCode: row.country_code,
      permitType: row.permit_type,
      audioUrl: signed.ok ? signed.signedUrl : "",
      durationSeconds: Number(row.duration_seconds),
      transcript: row.transcript,
      cardTheme: row.card_theme,
      isPublished: true,
      displayOrder: Number(row.display_order),
      createdAt: toIsoRequired(row.created_at),
    };
  });
}

/** All reviews for the admin manager. */
export async function listAdminAudioReviews(): Promise<AdminAudioReview[]> {
  const admin = await getActiveAdmin();
  if (!admin) throw new Error("Unauthorized");

  const client = getServiceClient();
  const { data, error } = await client
    .from("audio_reviews")
    .select("*")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(500);
  throwIfError(error, "Failed to load audio reviews");

  const rows = (data ?? []) as AudioReviewRow[];
  const signedUrls = await Promise.all(rows.map((row) => createSignedAudioReviewUrl(row.audio_storage_path)));

  return rows.map((row, index) =>
    mapReview(row, signedUrls[index]?.ok ? signedUrls[index].signedUrl : null),
  );
}

export async function createAudioReview(input: AudioReviewInput): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  const data = validateAudioReview(input);
  if (!data) return { ok: false, error: "validation" };

  const id = randomUUID();
  const now = new Date().toISOString();
  try {
    const { error } = await getServiceClient().from("audio_reviews").insert({
      id,
      name: data.name,
      nationality: data.nationality,
      country_code: data.countryCode,
      permit_type: data.permitType,
      audio_storage_path: data.audioStoragePath,
      audio_mime_type: data.audioMimeType,
      audio_size_bytes: data.audioSizeBytes,
      audio_original_name: data.audioOriginalName,
      duration_seconds: data.durationSeconds,
      transcript: data.transcript,
      card_theme: data.cardTheme,
      is_published: data.isPublished,
      display_order: data.displayOrder,
      created_at: now,
      updated_at: now,
    });
    throwIfError(error, "Failed to create audio review");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.audioReviewCreated, "audio_review", id, {
      published: data.isPublished,
      permitType: data.permitType,
    });
    return { ok: true, id };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function updateAudioReview(
  reviewId: string,
  input: {
    name?: string;
    nationality?: string;
    countryCode?: string;
    permitType?: string;
    transcript?: string | null;
    isPublished?: boolean;
    displayOrder?: number;
    durationSeconds?: number;
    audioStoragePath?: string;
    audioMimeType?: string;
    audioSizeBytes?: number;
    audioOriginalName?: string | null;
    cardTheme?: CardTheme | null;
  },
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(reviewId)) return { ok: false, error: "notFound" };

  const client = getServiceClient();
  const { data: existing, error: existingError } = await client
    .from("audio_reviews")
    .select("*")
    .eq("id", reviewId)
    .maybeSingle();
  throwIfError(existingError, "Failed to load audio review");
  if (!existing) return { ok: false, error: "notFound" };
  const row = existing as AudioReviewRow;

  const name = input.name !== undefined ? cleanText(input.name, MAX_NAME) : row.name;
  const nationality =
    input.nationality !== undefined ? cleanText(input.nationality, MAX_NATIONALITY) : row.nationality;
  const countryCode = (input.countryCode ?? row.country_code).toUpperCase();
  const permitType = (input.permitType ?? row.permit_type) as PermitType;
  const transcript =
    input.transcript !== undefined ? cleanText(input.transcript, MAX_TRANSCRIPT) || null : row.transcript;
  const isPublished = input.isPublished ?? row.is_published === true;
  const displayOrder =
    input.displayOrder !== undefined ? integerValue(input.displayOrder, 0, MAX_DISPLAY_ORDER) : row.display_order;
  const durationSeconds =
    input.durationSeconds !== undefined ? integerValue(input.durationSeconds, 0, MAX_DURATION_SECONDS) : row.duration_seconds;
  const audioStoragePath =
    input.audioStoragePath !== undefined ? cleanText(input.audioStoragePath, 300) : row.audio_storage_path;
  const audioMimeType = input.audioMimeType ?? row.audio_mime_type;
  const audioSizeBytes =
    input.audioSizeBytes !== undefined ? integerValue(input.audioSizeBytes, 1, 200 * 1024 * 1024) : row.audio_size_bytes;
  const cardTheme = (input.cardTheme ?? row.card_theme ?? null) as CardTheme | null;

  if (
    !name ||
    !nationality ||
    countryCode.length !== 2 ||
    !PERMIT_TYPES.has(permitType) ||
    displayOrder === null ||
    durationSeconds === null ||
    !audioStoragePath ||
    !(AUDIO_REVIEW_MIME_TYPES as readonly string[]).includes(audioMimeType) ||
    audioSizeBytes === null ||
    (cardTheme !== null && !CARD_THEMES.has(cardTheme))
  ) {
    return { ok: false, error: "validation" };
  }

  const now = new Date().toISOString();
  try {
    const { error } = await client
      .from("audio_reviews")
      .update({
        name,
        nationality,
        country_code: countryCode,
        permit_type: permitType,
        audio_storage_path: audioStoragePath,
        audio_mime_type: audioMimeType,
        audio_size_bytes: audioSizeBytes,
        audio_original_name:
          input.audioOriginalName !== undefined ? cleanText(input.audioOriginalName, 200) || null : row.audio_original_name,
        duration_seconds: durationSeconds,
        transcript,
        card_theme: cardTheme,
        is_published: isPublished,
        display_order: displayOrder,
        updated_at: now,
      })
      .eq("id", reviewId);
    throwIfError(error, "Failed to update audio review");
    await writeAuditLog(admin.id, AUDIT_ACTIONS.audioReviewUpdated, "audio_review", reviewId, {
      published: isPublished,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function deleteAudioReview(reviewId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(reviewId)) return { ok: false, error: "notFound" };

  const client = getServiceClient();
  const { data, error } = await client
    .from("audio_reviews")
    .select("id, audio_storage_path")
    .eq("id", reviewId)
    .maybeSingle();
  throwIfError(error, "Failed to load audio review");
  if (!data) return { ok: false, error: "notFound" };
  const row = data as { id: string; audio_storage_path: string };

  const { error: deleteError } = await client.from("audio_reviews").delete().eq("id", reviewId).select("id");
  throwIfError(deleteError, "Failed to delete audio review");

  await deleteStorageObjects([row.audio_storage_path]).catch(() => undefined);
  await writeAuditLog(admin.id, AUDIT_ACTIONS.audioReviewDeleted, "audio_review", reviewId);
  return { ok: true };
}

export async function setAudioReviewPublished(reviewId: string, isPublished: boolean): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(reviewId)) return { ok: false, error: "notFound" };

  const client = getServiceClient();
  const { data: existing, error: existingError } = await client
    .from("audio_reviews")
    .select("id")
    .eq("id", reviewId)
    .maybeSingle();
  throwIfError(existingError, "Failed to load audio review");
  if (!existing) return { ok: false, error: "notFound" };

  const nextPublished = isPublished === true;
  const now = new Date().toISOString();
  const { error } = await client
    .from("audio_reviews")
    .update({ is_published: nextPublished, updated_at: now })
    .eq("id", reviewId);
  throwIfError(error, "Failed to update audio review publication");
  await writeAuditLog(
    admin.id,
    nextPublished ? AUDIT_ACTIONS.audioReviewPublished : AUDIT_ACTIONS.audioReviewUnpublished,
    "audio_review",
    reviewId,
  );
  return { ok: true };
}

export async function reorderAudioReviews(orderedIds: string[]): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  const ids = Array.isArray(orderedIds) ? orderedIds : [];
  if (ids.length === 0 || ids.some((id) => !isSafeRecordId(id))) {
    return { ok: false, error: "validation" };
  }

  const client = getServiceClient();
  const { data, error } = await client.from("audio_reviews").select("id").in("id", ids);
  throwIfError(error, "Failed to verify audio reviews");
  const found = new Set((data ?? []).map((row) => row.id));
  if (ids.some((id) => !found.has(id))) return { ok: false, error: "notFound" };

  const now = new Date().toISOString();
  for (const [index, id] of ids.entries()) {
    const { error: updateError } = await client
      .from("audio_reviews")
      .update({ display_order: index, updated_at: now })
      .eq("id", id);
    throwIfError(updateError, "Failed to reorder audio reviews");
  }

  await writeAuditLog(admin.id, AUDIT_ACTIONS.audioReviewReordered, "audio_review", null, { count: ids.length });
  return { ok: true };
}
