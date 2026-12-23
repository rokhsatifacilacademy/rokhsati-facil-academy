import { NextResponse } from "next/server";

const NO_STORE = "no-store, max-age=0";

export function apiError(status: number, error: string, headers?: Record<string, string>) {
  return NextResponse.json(
    { ok: false, error },
    {
      status,
      headers: {
        "Cache-Control": NO_STORE,
        ...headers,
      },
    },
  );
}

export function apiOk<T extends Record<string, unknown>>(body: T, status = 200) {
  return NextResponse.json(
    { ok: true, ...body },
    {
      status,
      headers: {
        "Cache-Control": NO_STORE,
      },
    },
  );
}

/**
 * Rejects cross-site state-changing requests. Session cookies are SameSite=Lax
 * already; the Origin check is an extra layer for upload/progress endpoints.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    // Same-origin form posts and non-browser clients in tests may omit Origin;
    // the SameSite cookie remains the primary browser CSRF boundary.
    return true;
  }

  try {
    const originUrl = new URL(origin);
    const host =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host")?.trim() ||
      new URL(request.url).host;
    const proto =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      new URL(request.url).protocol.replace(":", "");

    return originUrl.host === host && originUrl.protocol === `${proto}:`;
  } catch {
    return false;
  }
}

export function parseContentLength(request: Request): number | null {
  const raw = request.headers.get("content-length");
  if (!raw || !/^\d+$/.test(raw.trim())) {
    return null;
  }

  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function sanitizeOriginalFilename(value: unknown): string {
  const raw = typeof value === "string" ? value : "";
  const base = raw.replace(/\\/g, "/").split("/").pop() ?? "";
  return base
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 200);
}

export function isUploadedFile(value: unknown): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    "arrayBuffer" in value &&
    typeof (value as { arrayBuffer?: unknown }).arrayBuffer === "function" &&
    "size" in value &&
    typeof (value as { size?: unknown }).size === "number" &&
    "name" in value &&
    typeof (value as { name?: unknown }).name === "string"
  );
}
