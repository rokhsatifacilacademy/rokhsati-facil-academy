/**
 * Utilities for storing and embedding Google Drive videos without exposing
 * direct download links to students.
 */

const GDRIVE_PREFIX = "gdrive:";

export function extractGoogleDriveFileId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith(GDRIVE_PREFIX)) {
    const id = trimmed.slice(GDRIVE_PREFIX.length).trim();
    return /^[a-zA-Z0-9_-]{10,}$/.test(id) ? id : null;
  }

  // Match /file/d/<ID>/...
  const fileMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch?.[1]) return fileMatch[1];

  // Match ?id=<ID> or &id=<ID>
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idParamMatch?.[1]) return idParamMatch[1];

  // Raw file ID
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function toGoogleDriveStoragePath(fileId: string): string {
  return `${GDRIVE_PREFIX}${fileId}`;
}

export function isGoogleDriveStoragePath(path: string | null | undefined): boolean {
  return typeof path === "string" && path.startsWith(GDRIVE_PREFIX);
}

export function getGoogleDriveEmbedUrl(pathOrId: string): string | null {
  const id = extractGoogleDriveFileId(pathOrId);
  if (!id) return null;
  return `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`;
}
