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

/**
 * Best-effort server-side lookup of a public Google Drive video's duration in seconds.
 * Tries the Drive v3 API if an API key is configured, then falls back to Drive's
 * public `get_video_info` and `/view` metadata endpoints.
 */
export async function fetchGoogleDriveVideoDurationSeconds(
  fileId: string,
): Promise<number | null> {
  const safeId = extractGoogleDriveFileId(fileId);
  if (!safeId) return null;

  const apiKey = process.env.GOOGLE_DRIVE_API_KEY || process.env.GOOGLE_API_KEY;
  if (apiKey) {
    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(safeId)}?fields=videoMediaMetadata(durationMillis)&key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(5000) },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          videoMediaMetadata?: { durationMillis?: string | number };
        };
        const millis = Number(json?.videoMediaMetadata?.durationMillis);
        if (Number.isFinite(millis) && millis > 0) {
          return Math.round(millis / 1000);
        }
      }
    } catch {
      // Fall through to public endpoints
    }
  }

  try {
    const res = await fetch(
      `https://drive.google.com/get_video_info?docid=${encodeURIComponent(safeId)}`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (res.ok) {
      const text = await res.text();
      const params = new URLSearchParams(text);
      const lengthSeconds = Number(params.get("length_seconds"));
      if (Number.isFinite(lengthSeconds) && lengthSeconds > 0) {
        return Math.round(lengthSeconds);
      }
    }
  } catch {
    // Fall through to HTML metadata fallback
  }

  try {
    const res = await fetch(
      `https://drive.google.com/file/d/${encodeURIComponent(safeId)}/view`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (res.ok) {
      const html = await res.text();
      const secondsMatch = html.match(/["']length_seconds["']?\s*[:=]\s*["']?(\d+)/);
      if (secondsMatch?.[1]) {
        const secs = Number(secondsMatch[1]);
        if (Number.isFinite(secs) && secs > 0) return Math.round(secs);
      }
      const millisMatch = html.match(/["']durationMillis["']\s*:\s*["']?(\d+)/);
      if (millisMatch?.[1]) {
        const millis = Number(millisMatch[1]);
        if (Number.isFinite(millis) && millis > 0) return Math.round(millis / 1000);
      }
    }
  } catch {
    // Best-effort only
  }

  return null;
}
