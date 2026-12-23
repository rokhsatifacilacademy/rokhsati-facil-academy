import "server-only";

import { createHash } from "node:crypto";

import { getServiceClient, throwIfError } from "@/lib/supabase/data";

const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;

export function buildLoginRateLimitKey(ip: string, identifier: string) {
  const digest = createHash("sha256")
    .update(`${ip.trim().toLowerCase()}|${identifier.trim().toLowerCase()}`)
    .digest("hex");
  return `login:${digest}`;
}

export type RateLimitState = {
  blocked: boolean;
  retryAfterSeconds: number;
};

type RateLimitRow = {
  failures: number;
  window_started_at: number;
  blocked_until: number | null;
};

async function readRateLimitRow(key: string): Promise<RateLimitRow | null> {
  const { data, error } = await getServiceClient()
    .from("rate_limits")
    .select("failures, window_started_at, blocked_until")
    .eq("key", key)
    .maybeSingle();
  throwIfError(error, "Failed to read login rate limit");
  return (data as RateLimitRow | null) ?? null;
}

export async function checkLoginRateLimit(
  key: string,
  now = Date.now(),
): Promise<RateLimitState> {
  const row = await readRateLimitRow(key);

  if (!row) {
    return { blocked: false, retryAfterSeconds: 0 };
  }

  const blockedUntil = row.blocked_until === null ? null : Number(row.blocked_until);
  if (blockedUntil && blockedUntil > now) {
    return { blocked: true, retryAfterSeconds: Math.ceil((blockedUntil - now) / 1000) };
  }

  if (now - Number(row.window_started_at) > WINDOW_MS) {
    const { error } = await getServiceClient().from("rate_limits").delete().eq("key", key);
    throwIfError(error, "Failed to clear expired rate limit");
    return { blocked: false, retryAfterSeconds: 0 };
  }

  if (Number(row.failures) >= MAX_FAILURES) {
    const nextBlockedUntil = now + BLOCK_MS;
    const { error } = await getServiceClient()
      .from("rate_limits")
      .update({ blocked_until: nextBlockedUntil })
      .eq("key", key);
    throwIfError(error, "Failed to update login rate limit");
    return { blocked: true, retryAfterSeconds: Math.ceil(BLOCK_MS / 1000) };
  }

  return { blocked: false, retryAfterSeconds: 0 };
}

export async function recordLoginFailure(key: string, now = Date.now()) {
  const row = await readRateLimitRow(key);
  const client = getServiceClient();

  if (!row || now - Number(row.window_started_at) > WINDOW_MS) {
    const { error } = await client.from("rate_limits").upsert(
      {
        key,
        failures: 1,
        window_started_at: now,
        blocked_until: null,
      },
      { onConflict: "key" },
    );
    throwIfError(error, "Failed to record login failure");
    return;
  }

  const failures = Number(row.failures) + 1;
  const blockedUntil = failures >= MAX_FAILURES ? now + BLOCK_MS : null;

  const { error } = await client
    .from("rate_limits")
    .update({ failures, blocked_until: blockedUntil })
    .eq("key", key);
  throwIfError(error, "Failed to record login failure");
}

export async function clearLoginRateLimit(key: string) {
  const { error } = await getServiceClient().from("rate_limits").delete().eq("key", key);
  throwIfError(error, "Failed to clear login rate limit");
}
