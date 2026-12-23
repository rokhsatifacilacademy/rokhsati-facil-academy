"use server";

import { getActiveAdmin } from "@/lib/auth/guards";
import { isSafeRecordId } from "@/lib/supabase/data";
import type { CardTheme } from "@/lib/data/audio-reviews";

import {
  createAudioReview,
  deleteAudioReview,
  getPublishedAudioReviews,
  listAdminAudioReviews,
  reorderAudioReviews,
  setAudioReviewPublished,
  updateAudioReview,
} from "@/lib/data/audio-reviews";
import type { MutationResult } from "@/lib/data/academy";

function safeString(value: unknown, max = 6000): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

export async function getPublishedAudioReviewsAction(): Promise<
  | { ok: true; reviews: Awaited<ReturnType<typeof getPublishedAudioReviews>> }
  | { ok: false, error: "unexpected" }
> {
  try {
    const reviews = await getPublishedAudioReviews();
    return { ok: true, reviews };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}

export async function createAudioReviewAction(input: {
  name: string;
  nationality: string;
  countryCode: string;
  permitType: string;
  transcript?: string | null;
  isPublished?: boolean;
  displayOrder?: number | string;
  durationSeconds?: number | string;
  audioStoragePath: string;
  audioMimeType: string;
  audioSizeBytes?: number | string;
  audioOriginalName?: string | null;
  cardTheme?: string | null;
}): Promise<MutationResult<{ id: string }>> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };

  return createAudioReview({
    name: safeString(input?.name, 160),
    nationality: safeString(input?.nationality, 80),
    countryCode: String(input?.countryCode ?? "").slice(0, 4),
    permitType: String(input?.permitType ?? ""),
    transcript: input?.transcript ?? null,
    isPublished: input?.isPublished === true,
    displayOrder: Number(input?.displayOrder ?? 0),
    durationSeconds: Number(input?.durationSeconds ?? 0),
    audioStoragePath: safeString(input?.audioStoragePath, 300),
    audioMimeType: String(input?.audioMimeType ?? ""),
    audioSizeBytes: Number(input?.audioSizeBytes ?? 0),
    audioOriginalName: input?.audioOriginalName ?? null,
    cardTheme: (input?.cardTheme ?? null) as CardTheme | null,
  });
}

export async function updateAudioReviewAction(
  reviewId: string,
  input: {
    name?: string;
    nationality?: string;
    countryCode?: string;
    permitType?: string;
    transcript?: string | null;
    isPublished?: boolean;
    displayOrder?: number | string;
    durationSeconds?: number | string;
    audioStoragePath?: string;
    audioMimeType?: string;
    audioSizeBytes?: number | string;
    audioOriginalName?: string | null;
    cardTheme?: string | null;
  },
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(reviewId)) return { ok: false, error: "notFound" };

  return updateAudioReview(reviewId, {
    name: input.name !== undefined ? safeString(input.name, 160) : undefined,
    nationality: input.nationality !== undefined ? safeString(input.nationality, 80) : undefined,
    countryCode: input.countryCode !== undefined ? String(input.countryCode).slice(0, 4) : undefined,
    permitType: input.permitType !== undefined ? String(input.permitType) : undefined,
    transcript: input.transcript,
    isPublished: input.isPublished === true ? true : input.isPublished === false ? false : undefined,
    displayOrder: input.displayOrder !== undefined ? Number(input.displayOrder) : undefined,
    durationSeconds: input.durationSeconds !== undefined ? Number(input.durationSeconds) : undefined,
    audioStoragePath: input.audioStoragePath !== undefined ? safeString(input.audioStoragePath, 300) : undefined,
    audioMimeType: input.audioMimeType !== undefined ? String(input.audioMimeType) : undefined,
    audioSizeBytes: input.audioSizeBytes !== undefined ? Number(input.audioSizeBytes) : undefined,
    audioOriginalName: input.audioOriginalName,
    cardTheme: (input.cardTheme ?? null) as CardTheme | null,
  });
}

export async function deleteAudioReviewAction(reviewId: string): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(reviewId)) return { ok: false, error: "notFound" };
  return deleteAudioReview(reviewId);
}

export async function setAudioReviewPublishedAction(
  reviewId: string,
  isPublished: boolean,
): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  if (!isSafeRecordId(reviewId)) return { ok: false, error: "notFound" };
  return setAudioReviewPublished(reviewId, isPublished === true);
}

export async function reorderAudioReviewsAction(orderedIds: unknown): Promise<MutationResult> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  return reorderAudioReviews(Array.isArray(orderedIds) ? orderedIds.map(String) : []);
}

/** Admin reads: all audio reviews with signed preview URLs. */
export async function listAdminAudioReviewsAction(): Promise<
  | { ok: true; items: Awaited<ReturnType<typeof listAdminAudioReviews>> }
  | { ok: false, error: "unauthorized" | "unexpected" }
> {
  const admin = await getActiveAdmin();
  if (!admin) return { ok: false, error: "unauthorized" };
  try {
    const items = await listAdminAudioReviews();
    return { ok: true, items };
  } catch {
    return { ok: false, error: "unexpected" };
  }
}
