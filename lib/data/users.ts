import "server-only";

import type { PreferredLanguage, UserRole, UserStatus } from "@/lib/auth/session";
import { normalizeUsername } from "@/lib/username";
import {
  escapePostgrestLike,
  getServiceClient,
  isUuid,
  mapRoleFromDb,
  mapStatusFromDb,
  throwIfError,
  toIso,
  toIsoRequired,
} from "@/lib/supabase/data";

export type LoginUserRow = {
  id: string;
  role: UserRole;
  full_name: string;
  email: string;
  username: string | null;
  status: UserStatus;
  preferred_language: PreferredLanguage;
  must_change_password: boolean;
  session_version: number;
  supabase_user_id: string | null;
  created_at: string;
  last_login_at: string | null;
};

type ProfileSelectRow = {
  id: string;
  role: string;
  full_name: string;
  email: string;
  username: string | null;
  status: string;
  preferred_language: PreferredLanguage;
  must_change_password: boolean;
  session_version: number;
  created_at: string;
  last_login_at: string | null;
};

const LOGIN_COLUMNS = `id, role, full_name, email, username, status, preferred_language,
  must_change_password, session_version, created_at, last_login_at`;

function mapLoginRow(row: ProfileSelectRow): LoginUserRow {
  return {
    id: row.id,
    role: mapRoleFromDb(row.role),
    full_name: row.full_name,
    email: row.email,
    username: row.username,
    status: mapStatusFromDb(row.status),
    preferred_language: row.preferred_language,
    must_change_password: row.must_change_password === true,
    session_version: Number(row.session_version ?? 0),
    supabase_user_id: row.id,
    created_at: toIsoRequired(row.created_at),
    last_login_at: toIso(row.last_login_at),
  };
}

/** Finds an account by email or username (case-insensitive, email first). */
export async function findUserForLogin(identifier: string): Promise<LoginUserRow | null> {
  const trimmed = identifier.trim();
  if (!trimmed || trimmed.length > 320) {
    return null;
  }

  const client = getServiceClient();
  const pattern = escapePostgrestLike(trimmed);

  const { data: byEmail, error: emailError } = await client
    .from("student_profiles")
    .select(LOGIN_COLUMNS)
    .ilike("email", pattern)
    .limit(1);
  throwIfError(emailError, "Failed to find account by email");

  const emailRow = (byEmail as ProfileSelectRow[] | null)?.[0];
  if (emailRow) {
    return mapLoginRow(emailRow);
  }

  const usernameIdentifier = normalizeUsername(trimmed) ?? trimmed;
  const { data: byUsername, error: usernameError } = await client
    .from("student_profiles")
    .select(LOGIN_COLUMNS)
    .ilike("username", escapePostgrestLike(usernameIdentifier))
    .limit(1);
  throwIfError(usernameError, "Failed to find account by username");

  const usernameRow = (byUsername as ProfileSelectRow[] | null)?.[0];
  return usernameRow ? mapLoginRow(usernameRow) : null;
}

/** Finds an account profile by its Supabase Auth / profile UUID. */
export async function findUserById(userId: string): Promise<LoginUserRow | null> {
  if (!isUuid(userId)) {
    return null;
  }

  const { data, error } = await getServiceClient()
    .from("student_profiles")
    .select(LOGIN_COLUMNS)
    .eq("id", userId)
    .maybeSingle();
  throwIfError(error, "Failed to find account");
  if (!data) return null;
  return mapLoginRow(data as ProfileSelectRow);
}

export async function updateLastLogin(userId: string): Promise<void> {
  if (!isUuid(userId)) return;
  const now = new Date().toISOString();
  const { error } = await getServiceClient()
    .from("student_profiles")
    .update({ last_login_at: now, updated_at: now })
    .eq("id", userId);
  throwIfError(error, "Failed to update last login");
}

export async function getPublicUserById(userId: string) {
  if (!isUuid(userId)) {
    return null;
  }

  const { data, error } = await getServiceClient()
    .from("student_profiles")
    .select("id, role, status, session_version, must_change_password, created_at, email, username")
    .eq("id", userId)
    .maybeSingle();
  throwIfError(error, "Failed to load account");

  if (!data) return null;
  const row = data as {
    id: string;
    role: string;
    status: string;
    session_version: number;
    must_change_password: boolean;
    created_at: string;
    email: string;
    username: string | null;
  };

  return {
    id: row.id,
    role: mapRoleFromDb(row.role),
    status: mapStatusFromDb(row.status),
    session_version: Number(row.session_version ?? 0),
    must_change_password: row.must_change_password === true,
    created_at: toIsoRequired(row.created_at),
    email: row.email,
    username: row.username,
  };
}
