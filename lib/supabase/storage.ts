import "server-only";

import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "./config";

/**
 * Private Storage bucket that holds lesson videos and thumbnails.
 * The bucket is never public: the browser only ever receives short-lived
 * signed URLs after the app's server has authorized the request.
 */
export const ACADEMY_STORAGE_BUCKET = "academy-videos";

export const LESSON_VIDEO_MIME_TYPES = ["video/mp4", "video/webm"] as const;
export const LESSON_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export type LessonVideoMimeType = (typeof LESSON_VIDEO_MIME_TYPES)[number];
export type LessonImageMimeType = (typeof LESSON_IMAGE_MIME_TYPES)[number];

/** Effectively unlimited app-level upload limit (subject only to Supabase/host limits). */
export const STORAGE_BUCKET_MAX_BYTES = Number.MAX_SAFE_INTEGER;
export const DEFAULT_LESSON_VIDEO_MAX_BYTES = STORAGE_BUCKET_MAX_BYTES;
export const MIN_LESSON_VIDEO_MAX_BYTES = 1024 * 1024;
export const LESSON_THUMBNAIL_MAX_BYTES = 5 * 1024 * 1024;

export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300;
const MIN_SIGNED_URL_TTL_SECONDS = 30;
const MAX_SIGNED_URL_TTL_SECONDS = 600;

/**
 * Admin-configured upload limit. It is validated at startup and clamped here so
 * a bad environment value can never exceed the private bucket's own limit.
 */
export function getLessonVideoMaxBytes(): number {
  const raw = process.env.LESSON_VIDEO_MAX_BYTES?.trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return DEFAULT_LESSON_VIDEO_MAX_BYTES;
  }

  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) {
    return DEFAULT_LESSON_VIDEO_MAX_BYTES;
  }

  return Math.min(STORAGE_BUCKET_MAX_BYTES, Math.max(MIN_LESSON_VIDEO_MAX_BYTES, parsed));
}

export function getSignedUrlTtlSeconds(): number {
  const raw = process.env.LESSON_SIGNED_URL_TTL_SECONDS?.trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return DEFAULT_SIGNED_URL_TTL_SECONDS;
  }

  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) {
    return DEFAULT_SIGNED_URL_TTL_SECONDS;
  }

  return Math.min(MAX_SIGNED_URL_TTL_SECONDS, Math.max(MIN_SIGNED_URL_TTL_SECONDS, parsed));
}

function ascii(bytes: Uint8Array, start: number, length: number) {
  if (bytes.length < start + length) return "";
  let out = "";
  for (let index = 0; index < length; index += 1) {
    out += String.fromCharCode(bytes[start + index]);
  }
  return out;
}

/**
 * Detects the real video container from its leading bytes. The browser-provided
 * MIME type and file extension are never trusted on their own.
 */
export function detectVideoContainer(bytes: Uint8Array): LessonVideoMimeType | null {
  if (!bytes || bytes.length < 12) {
    return null;
  }

  // ISO Base Media File Format (MP4): size (4 bytes) + "ftyp" at offset 4.
  if (ascii(bytes, 4, 4) === "ftyp") {
    const majorBrand = ascii(bytes, 8, 4);
    const compatibleBrands = ascii(bytes, 16, Math.min(64, bytes.length - 16));
    const signature = `${majorBrand} ${compatibleBrands}`;
    // Reject HEIF/AVIF images that also use the ISO BMFF `ftyp` box.
    if (/(heic|heix|hevc|mif1|msf1|avif|avis)/i.test(signature)) {
      return null;
    }
    return "video/mp4";
  }

  // WebM is an EBML document whose DocType is "webm".
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    const header = ascii(bytes, 0, Math.min(bytes.length, 96));
    if (header.includes("webm")) {
      return "video/webm";
    }
  }

  return null;
}

export function detectImageContainer(bytes: Uint8Array): LessonImageMimeType | null {
  if (!bytes || bytes.length < 12) {
    return null;
  }

  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    return "image/webp";
  }

  return null;
}

export function extensionForMimeType(mimeType: LessonVideoMimeType | LessonImageMimeType) {
  switch (mimeType) {
    case "video/mp4":
      return "mp4";
    case "video/webm":
      return "webm";
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
  }
}

export function extensionOfFilename(filename: string): string {
  const cleaned = filename.trim().toLowerCase();
  const dot = cleaned.lastIndexOf(".");
  if (dot <= 0 || dot === cleaned.length - 1) return "";
  return cleaned.slice(dot + 1);
}

/**
 * Validates the submitted video's extension, declared MIME type and actual
 * container. Returns the verified MIME type or a safe error code.
 */
export function validateLessonVideoFile(input: {
  filename: string;
  declaredMimeType: string;
  bytes: Uint8Array;
  sizeBytes: number;
  maxBytes: number;
}):
  | { ok: true, mimeType: LessonVideoMimeType; extension: string; sizeBytes: number }
  | { ok: false, error: "empty" | "tooLarge" | "unsupportedType" | "invalidContent" } {
  const { filename, declaredMimeType, bytes, sizeBytes, maxBytes } = input;

  if (sizeBytes <= 0 || bytes.length === 0) {
    return { ok: false, error: "empty" };
  }

  if (sizeBytes > maxBytes || bytes.length > maxBytes) {
    return { ok: false, error: "tooLarge" };
  }

  const extension = extensionOfFilename(filename);
  if (extension !== "mp4" && extension !== "webm") {
    return { ok: false, error: "unsupportedType" };
  }

  const normalizedDeclared = declaredMimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (
    normalizedDeclared &&
    normalizedDeclared !== "application/octet-stream" &&
    normalizedDeclared !== "video/mp4" &&
    normalizedDeclared !== "video/webm"
  ) {
    return { ok: false, error: "unsupportedType" };
  }

  const container = detectVideoContainer(bytes);
  if (!container) {
    return { ok: false, error: "invalidContent" };
  }

  // Extension, declared type (when present) and real container must agree.
  const expectedExtension = extensionForMimeType(container);
  if (extension !== expectedExtension) {
    return { ok: false, error: "invalidContent" };
  }

  if (normalizedDeclared && normalizedDeclared !== container) {
    return { ok: false, error: "invalidContent" };
  }

  return { ok: true, mimeType: container, extension, sizeBytes };
}

export function validateLessonImageFile(input: {
  filename: string;
  declaredMimeType: string;
  bytes: Uint8Array;
  sizeBytes: number;
  maxBytes: number;
}):
  | { ok: true, mimeType: LessonImageMimeType; extension: string; sizeBytes: number }
  | { ok: false, error: "empty" | "tooLarge" | "unsupportedType" | "invalidContent" } {
  const { filename, declaredMimeType, bytes, sizeBytes, maxBytes } = input;

  if (sizeBytes <= 0 || bytes.length === 0) {
    return { ok: false, error: "empty" };
  }

  if (sizeBytes > maxBytes || bytes.length > maxBytes) {
    return { ok: false, error: "tooLarge" };
  }

  const extension = extensionOfFilename(filename);
  const allowedExtensions = new Set(["png", "jpg", "jpeg", "webp"]);
  if (!allowedExtensions.has(extension)) {
    return { ok: false, error: "unsupportedType" };
  }

  const normalizedDeclared = declaredMimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (
    normalizedDeclared &&
    normalizedDeclared !== "application/octet-stream" &&
    !(LESSON_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedDeclared)
  ) {
    return { ok: false, error: "unsupportedType" };
  }

  const container = detectImageContainer(bytes);
  if (!container) {
    return { ok: false, error: "invalidContent" };
  }

  const extensionMatches =
    (container === "image/jpeg" && (extension === "jpg" || extension === "jpeg")) ||
    (container === "image/png" && extension === "png") ||
    (container === "image/webp" && extension === "webp");

  if (!extensionMatches) {
    return { ok: false, error: "invalidContent" };
  }

  if (normalizedDeclared && normalizedDeclared !== container) {
    return { ok: false, error: "invalidContent" };
  }

  return { ok: true, mimeType: container, extension, sizeBytes };
}

const STORAGE_PATH_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,300}$/;

/** Storage paths are always relative object keys inside the private bucket. */
export function isSafeStoragePath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    STORAGE_PATH_PATTERN.test(value) &&
    !value.includes("..") &&
    !value.includes("//") &&
    !value.startsWith("/") &&
    !value.endsWith("/")
  );
}

export type StorageObjectInfo = { exists: true; sizeBytes: number | null } | { exists: false };

function storageAdminClient() {
  if (!isSupabaseAdminConfigured()) {
    return null;
  }

  try {
    return createSupabaseAdminClient().storage.from(ACADEMY_STORAGE_BUCKET);
  } catch {
    return null;
  }
}

export type UploadStorageObjectResult =
  { ok: true, path: string } | { ok: false, error: "notConfigured" | "uploadFailed" };

/** Uploads a new private object. Never overwrites an existing key. */
export async function uploadStorageObject(input: {
  path: string;
  bytes: Uint8Array;
  contentType: LessonVideoMimeType | LessonImageMimeType;
}): Promise<UploadStorageObjectResult> {
  if (!isSafeStoragePath(input.path)) {
    return { ok: false, error: "uploadFailed" };
  }

  const bucket = storageAdminClient();
  if (!bucket) {
    return { ok: false, error: "notConfigured" };
  }

  try {
    const { error } = await bucket.upload(input.path, input.bytes, {
      contentType: input.contentType,
      upsert: false,
      cacheControl: "3600",
    });

    if (error) {
      return { ok: false, error: "uploadFailed" };
    }

    return { ok: true, path: input.path };
  } catch {
    return { ok: false, error: "uploadFailed" };
  }
}

export type CopyStorageObjectResult =
  | { ok: true; path: string }
  | { ok: false; error: "notConfigured" | "copyFailed" };

/** Copies an existing private object to a fresh key. Never overwrites. */
export async function copyStorageObject(input: {
  fromPath: string;
  toPath: string;
}): Promise<CopyStorageObjectResult> {
  if (
    !isSafeStoragePath(input.fromPath) ||
    !isSafeStoragePath(input.toPath) ||
    input.fromPath === input.toPath
  ) {
    return { ok: false, error: "copyFailed" };
  }

  const bucket = storageAdminClient();
  if (!bucket) {
    return { ok: false, error: "notConfigured" };
  }

  try {
    const { error } = await bucket.copy(input.fromPath, input.toPath);
    if (error) {
      return { ok: false, error: "copyFailed" };
    }

    return { ok: true, path: input.toPath };
  } catch {
    return { ok: false, error: "copyFailed" };
  }
}

/** Confirms the uploaded object is actually present in private storage. */
export async function verifyStorageObject(path: string): Promise<StorageObjectInfo> {
  if (!isSafeStoragePath(path)) {
    return { exists: false };
  }

  const bucket = storageAdminClient();
  if (!bucket) {
    return { exists: false };
  }

  try {
    const { data, error } = await bucket.info(path);
    if (error || !data) {
      return { exists: false };
    }

    const record = data as unknown as Record<string, unknown>;
    const candidate = record.size ?? record.contentLength ?? record.content_length;
    const sizeBytes =
      typeof candidate === "number" && Number.isFinite(candidate) ? candidate : null;

    return { exists: true, sizeBytes };
  } catch {
    return { exists: false };
  }
}

export type SignedStorageUrlResult =
  | { ok: true, signedUrl: string; expiresInSeconds: number }
  | { ok: false, error: "notConfigured" | "signFailed" };

/** Issues a short-lived signed URL for a private object. */
export async function createSignedStorageUrl(
  path: string,
  expiresInSeconds = getSignedUrlTtlSeconds(),
): Promise<SignedStorageUrlResult> {
  if (!isSafeStoragePath(path)) {
    return { ok: false, error: "signFailed" };
  }

  const bucket = storageAdminClient();
  if (!bucket) {
    return { ok: false, error: "notConfigured" };
  }

  const ttl = Math.min(
    MAX_SIGNED_URL_TTL_SECONDS,
    Math.max(MIN_SIGNED_URL_TTL_SECONDS, Math.trunc(expiresInSeconds)),
  );

  try {
    const { data, error } = await bucket.createSignedUrl(path, ttl);
    if (error || !data?.signedUrl) {
      return { ok: false, error: "signFailed" };
    }

    return { ok: true, signedUrl: data.signedUrl, expiresInSeconds: ttl };
  } catch {
    return { ok: false, error: "signFailed" };
  }
}

export type DeleteStorageObjectsResult = { ok: true } | { ok: false, error: string };

/**
 * Removes private objects. Removing an already-missing object is treated as
 * success so cleanup paths stay idempotent.
 */
export async function deleteStorageObjects(paths: string[]): Promise<DeleteStorageObjectsResult> {
  const safePaths = paths.filter((path) => isSafeStoragePath(path));
  if (safePaths.length !== paths.length) {
    return { ok: false, error: "invalidPath" };
  }

  if (safePaths.length === 0) {
    return { ok: true };
  }

  const bucket = storageAdminClient();
  if (!bucket) {
    return { ok: false, error: "notConfigured" };
  }

  try {
    const { error } = await bucket.remove(safePaths);
    if (error) {
      return { ok: false, error: "removeFailed" };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: "removeFailed" };
  }
}

/* -------------------------------------------------------------------------- */
/* Audio student reviews (testimonials)                                       */
/* -------------------------------------------------------------------------- */

/** Private Storage bucket that holds audio review files. */
export const AUDIO_STORAGE_BUCKET = "academy-audio";

export const AUDIO_REVIEW_MIME_TYPES = ["audio/mpeg", "audio/wav", "audio/mp4", "audio/ogg", "audio/webm"] as const;
export type AudioReviewMimeType = (typeof AUDIO_REVIEW_MIME_TYPES)[number];

/** Bucket hard limit (20 MB), tightened by AUDIO_REVIEW_MAX_BYTES when set. */
export const DEFAULT_AUDIO_REVIEW_MAX_BYTES = 20 * 1024 * 1024;
export const MIN_AUDIO_REVIEW_MAX_BYTES = 1024 * 1024;

export function getAudioReviewMaxBytes(): number {
  const raw = process.env.AUDIO_REVIEW_MAX_BYTES?.trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return DEFAULT_AUDIO_REVIEW_MAX_BYTES;
  }

  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) {
    return DEFAULT_AUDIO_REVIEW_MAX_BYTES;
  }

  return Math.min(DEFAULT_AUDIO_REVIEW_MAX_BYTES, Math.max(MIN_AUDIO_REVIEW_MAX_BYTES, parsed));
}

/**
 * Detects the real audio container from its leading bytes. The browser-provided
 * MIME type and file extension are never trusted on their own.
 */
export function detectAudioContainer(bytes: Uint8Array): AudioReviewMimeType | null {
  if (!bytes || bytes.length < 4) {
    return null;
  }

  // MP3: ID3 tag or MPEG audio frame sync.
  if (ascii(bytes, 0, 3) === "ID3") {
    return "audio/mpeg";
  }

  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xf0) === 0xf0) {
    return "audio/mpeg";
  }

  // WAV: RIFF container with WAVE wave format.
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WAVE") {
    return "audio/wav";
  }

  // OGG: OggS page signature.
  if (ascii(bytes, 0, 4) === "OggS") {
    return "audio/ogg";
  }

  // WebM / Matroska: EBML header.
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    const header = ascii(bytes, 0, Math.min(bytes.length, 96));
    if (header.includes("webm")) {
      return "audio/webm";
    }
  }

  // MP4 / M4A: ISO BMFF `ftyp` box; accept audio-oriented brands.
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4);
    if (/(m4a|m4b|isom)/i.test(brand)) {
      return "audio/mp4";
    }
  }

  return null;
}

export function audioExtensionForMimeType(mimeType: AudioReviewMimeType): string {
  switch (mimeType) {
    case "audio/mpeg":
      return "mp3";
    case "audio/wav":
      return "wav";
    case "audio/mp4":
      return "m4a";
    case "audio/ogg":
      return "ogg";
    case "audio/webm":
      return "webm";
  }
}

export function validateAudioReviewFile(input: {
  filename: string;
  declaredMimeType: string;
  bytes: Uint8Array;
  sizeBytes: number;
  maxBytes: number;
}):
  | { ok: true, mimeType: AudioReviewMimeType; extension: string; sizeBytes: number }
  | { ok: false, error: "empty" | "tooLarge" | "unsupportedType" | "invalidContent" } {
  const { filename, declaredMimeType, bytes, sizeBytes, maxBytes } = input;

  if (sizeBytes <= 0 || bytes.length === 0) {
    return { ok: false, error: "empty" };
  }

  if (sizeBytes > maxBytes || bytes.length > maxBytes) {
    return { ok: false, error: "tooLarge" };
  }

  const extension = extensionOfFilename(filename);
  const allowedExtensions = new Set(["mp3", "wav", "m4a", "ogg", "webm"]);
  if (!allowedExtensions.has(extension)) {
    return { ok: false, error: "unsupportedType" };
  }

  const normalizedDeclared = declaredMimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (
    normalizedDeclared &&
    normalizedDeclared !== "application/octet-stream" &&
    !(AUDIO_REVIEW_MIME_TYPES as readonly string[]).includes(normalizedDeclared)
  ) {
    return { ok: false, error: "unsupportedType" };
  }

  const container = detectAudioContainer(bytes);
  if (!container) {
    return { ok: false, error: "invalidContent" };
  }

  const expectedExtension = audioExtensionForMimeType(container);
  if (extension !== expectedExtension) {
    return { ok: false, error: "invalidContent" };
  }

  if (normalizedDeclared && normalizedDeclared !== container) {
    return { ok: false, error: "invalidContent" };
  }

  return { ok: true, mimeType: container, extension, sizeBytes };
}

function audioStorageAdminClient() {
  if (!isSupabaseAdminConfigured()) {
    return null;
  }

  try {
    return createSupabaseAdminClient().storage.from(AUDIO_STORAGE_BUCKET);
  } catch {
    return null;
  }
}

export type UploadAudioReviewResult =
  | { ok: true, path: string }
  | { ok: false, error: "notConfigured" | "uploadFailed" };

/** Uploads a new private audio object. Never overwrites an existing key. */
export async function verifyAudioReviewObject(path: string): Promise<StorageObjectInfo> {
  if (!isSafeStoragePath(path)) {
    return { exists: false };
  }

  const bucket = audioStorageAdminClient();
  if (!bucket) {
    return { exists: false };
  }

  try {
    const { data, error } = await bucket.info(path);
    if (error || !data) {
      return { exists: false };
    }
    return {
      exists: true,
      sizeBytes: typeof data.size === "number" ? data.size : null,
    };
  } catch {
    return { exists: false };
  }
}

export async function uploadAudioReviewObject(input: {
  path: string;
  bytes: Uint8Array;
  contentType: AudioReviewMimeType;
}): Promise<UploadAudioReviewResult> {
  if (!isSafeStoragePath(input.path)) {
    return { ok: false, error: "uploadFailed" };
  }

  const bucket = audioStorageAdminClient();
  if (!bucket) {
    return { ok: false, error: "notConfigured" };
  }

  try {
    const { error } = await bucket.upload(input.path, input.bytes, {
      contentType: input.contentType,
      upsert: false,
      cacheControl: "3600",
    });

    if (error) {
      return { ok: false, error: "uploadFailed" };
    }

    return { ok: true, path: input.path };
  } catch {
    return { ok: false, error: "uploadFailed" };
  }
}

/** Issues a short-lived signed URL for a private audio object. */
export async function createSignedAudioReviewUrl(
  path: string,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
): Promise<SignedStorageUrlResult> {
  if (!isSafeStoragePath(path)) {
    return { ok: false, error: "signFailed" };
  }

  const bucket = audioStorageAdminClient();
  if (!bucket) {
    return { ok: false, error: "signFailed" };
  }

  const ttl = Math.min(
    MAX_SIGNED_URL_TTL_SECONDS,
    Math.max(MIN_SIGNED_URL_TTL_SECONDS, Math.trunc(expiresInSeconds)),
  );

  try {
    const { data, error } = await bucket.createSignedUrl(path, ttl);
    if (error || !data?.signedUrl) {
      return { ok: false, error: "signFailed" };
    }

    return { ok: true, signedUrl: data.signedUrl, expiresInSeconds: ttl };
  } catch {
    return { ok: false, error: "signFailed" };
  }
}
