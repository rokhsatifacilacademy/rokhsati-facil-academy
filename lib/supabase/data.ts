import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { createSupabaseAdminClient, isSupabaseAdminConfigured } from "./config";

export type AppRole = "STUDENT" | "ADMIN";
export type AppStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "INACTIVE";
export type DbRole = "admin" | "student";
export type DbStatus = "active" | "pending" | "suspended" | "inactive";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** Record id guard: every persisted content/profile id is a UUID. */
export function isSafeRecordId(value: unknown): value is string {
  return isUuid(value);
}

/**
 * Returns a privileged server-only Supabase client. All application data access
 * goes through this client (or an explicitly verified user-scoped client for
 * auth operations); the browser never talks to Supabase directly.
 */
export function getServiceClient(): SupabaseClient {
  if (!isSupabaseAdminConfigured()) {
    throw new Error("Supabase admin credentials are not configured.");
  }
  return createSupabaseAdminClient();
}

export function throwIfError(
  error: { message?: string; code?: string; details?: string } | null,
  context = "Supabase request failed",
): void {
  if (!error) return;
  const details = [error.message, error.code, error.details].filter(Boolean).join(" | ");
  throw new Error(details ? `${context}: ${details}` : context);
}

export function unwrap<T>(
  result: { data: T | null; error: { message?: string; code?: string; details?: string } | null },
  context = "Supabase request failed",
): T {
  throwIfError(result.error, context);
  if (result.data === null) {
    throw new Error(`${context}: no data returned`);
  }
  return result.data;
}

/** Converts Supabase timestamptz values to the ISO-8601 shape used by the UI. */
export function toIso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value !== "string" || value.length === 0) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

export function toIsoRequired(value: unknown): string {
  return toIso(value) ?? new Date(0).toISOString();
}

export function mapRoleFromDb(value: unknown): AppRole {
  return String(value).toLowerCase() === "admin" ? "ADMIN" : "STUDENT";
}

export function mapRoleToDb(value: AppRole | "admin" | "student"): DbRole {
  return String(value).toLowerCase() === "admin" ? "admin" : "student";
}

export function mapStatusFromDb(value: unknown): AppStatus {
  switch (String(value).toLowerCase()) {
    case "pending":
      return "PENDING";
    case "suspended":
      return "SUSPENDED";
    case "inactive":
      return "INACTIVE";
    default:
      return "ACTIVE";
  }
}

export function mapStatusToDb(value: AppStatus | DbStatus): DbStatus {
  switch (String(value).toLowerCase()) {
    case "pending":
      return "pending";
    case "suspended":
      return "suspended";
    case "inactive":
      return "inactive";
    default:
      return "active";
  }
}

export function parseJsonValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function uniqueValidUuids(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value): value is string => isUuid(value)))];
}

/** Escapes a value for use inside a PostgREST `or`/`ilike` filter. */
export function escapePostgrestLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}
