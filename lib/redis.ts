/**
 * Lightweight Upstash Redis REST client for caching Supabase signed image URLs.
 * Falls back gracefully (no-op) when UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
 * are not configured.
 */

function getRedisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

export async function redisGet(key: string): Promise<string | null> {
  const cfg = getRedisConfig();
  if (!cfg) return null;

  try {
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    return typeof data.result === "string" ? data.result : null;
  } catch {
    return null;
  }
}

export async function redisSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  const cfg = getRedisConfig();
  if (!cfg) return;

  try {
    await fetch(`${cfg.url}/set/${encodeURIComponent(key)}/${encodeURIComponent(value)}/EX/${Math.max(10, Math.floor(ttlSeconds))}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}` },
      cache: "no-store",
    });
  } catch {
    // Graceful fallback: ignore Redis write errors
  }
}

/**
 * Cache Supabase signed image URLs in Redis for `ttlSeconds` (default 240s,
 * safely under the 300s default signed URL lifetime).
 */
export async function getCachedSignedImageUrl<T extends { ok: true; signedUrl: string } | { ok: false }>(
  storagePath: string,
  fetcher: () => Promise<T>,
  ttlSeconds = 240,
): Promise<T | { ok: true; signedUrl: string }> {
  const cacheKey = `img:signed:${storagePath}`;
  const cached = await redisGet(cacheKey);
  if (cached) {
    return { ok: true, signedUrl: cached };
  }

  const result = await fetcher();
  if (result.ok) {
    void redisSet(cacheKey, result.signedUrl, ttlSeconds);
  }
  return result;
}
