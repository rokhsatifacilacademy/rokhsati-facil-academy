-- Rokhsati Fácil Academy — Supabase-only persistence.
--
-- Apply after 20261218000000_admin_console.sql in the Supabase SQL editor
-- (or with `supabase db push`).
--
-- The application no longer uses a local SQLite file. Supabase is the single
-- source of truth for authentication, profiles, sessions, rate limits, audit
-- logs, legacy reading/test content and the admin-managed academy content.
--
-- Security model:
--   * `student_profiles` remains keyed by `auth.users.id` and now also owns
--     the application username, WhatsApp, password-change and session-version
--     metadata that previously lived in the local SQLite `users` table.
--   * `sessions`, `supabase_auth_sessions`, `rate_limits` and `audit_logs` are
--     server-only tables: RLS is enabled, all privileges are revoked from
--     `public`, `anon` and `authenticated`, and only `service_role` may access
--     them.
--   * Legacy reading/test tables (`reading_modules`, `reading_lessons`,
--     `reading_lesson_progress`, `tests`, `reading_questions`,
--     `reading_question_options`, `test_questions`, `test_attempts`,
--     `attempt_answers`) are also server-only and use names that do not
--     collide with the academy content tables.

-- ---------------------------------------------------------------------------
-- 1. Extend student_profiles for the Supabase-only application
-- ---------------------------------------------------------------------------

alter table public.student_profiles
  add column if not exists username text,
  add column if not exists whatsapp text,
  add column if not exists must_change_password boolean not null default false,
  add column if not exists session_version integer not null default 0,
  add column if not exists last_login_at timestamptz,
  add column if not exists password_changed_at timestamptz,
  add column if not exists activated_at timestamptz;

alter table public.student_profiles
  drop constraint if exists student_profiles_status_check;

alter table public.student_profiles
  add constraint student_profiles_status_check
  check (status in ('active', 'pending', 'suspended', 'inactive'));


create unique index if not exists student_profiles_username_lower_key
  on public.student_profiles (lower(username))
  where username is not null;

create index if not exists student_profiles_role_status_idx
  on public.student_profiles (role, status);

create or replace function public.handle_new_student_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_language text;
  raw_status text;
  resolved_language text;
  resolved_status text;
  resolved_name text;
begin
  raw_language := new.raw_user_meta_data ->> 'preferred_language';
  resolved_language := case
    when raw_language in ('ar', 'es', 'fr') then raw_language
    else 'es'
  end;

  -- Only service-role code can write app_metadata. Student accounts created by
  -- the academy start as pending until the administrator activates them.
  raw_status := new.raw_app_meta_data ->> 'student_status';
  resolved_status := case
    when raw_status in ('active', 'pending', 'suspended', 'inactive') then raw_status
    else 'active'
  end;

  resolved_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if resolved_name is null then
    resolved_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Student');
  end if;

  insert into public.student_profiles (id, full_name, email, status, preferred_language)
  values (new.id, resolved_name, coalesce(new.email, ''), resolved_status, resolved_language)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_student_profile() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Server-only operational tables
-- ---------------------------------------------------------------------------

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  user_id uuid not null references public.student_profiles (id) on delete cascade,
  remember boolean not null default false,
  session_version integer not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  ip text,
  user_agent text
);

create index if not exists sessions_user_idx on public.sessions (user_id);
create index if not exists sessions_expires_idx on public.sessions (expires_at);

-- Supabase tokens are never stored in the browser. They live in this
-- server-side table, encrypted with AUTH_SECRET, keyed by the opaque local
-- session cookie. Deleting the session cascades to this row.
create table if not exists public.supabase_auth_sessions (
  session_id uuid primary key references public.sessions (id) on delete cascade,
  supabase_user_id uuid not null,
  access_token_encrypted text not null,
  refresh_token_encrypted text not null,
  expires_at bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists supabase_auth_sessions_user_idx
  on public.supabase_auth_sessions (supabase_user_id);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.student_profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_idx
  on public.audit_logs (created_at desc);

create table if not exists public.rate_limits (
  key text primary key,
  failures integer not null default 0,
  window_started_at bigint not null,
  blocked_until bigint
);

-- ---------------------------------------------------------------------------
-- 3. Legacy reading-and-tests tables (server-only, non-colliding names)
-- ---------------------------------------------------------------------------

create table if not exists public.reading_modules (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_es text not null,
  title_fr text not null,
  title_ar text not null,
  description_es text not null,
  description_fr text not null,
  description_ar text not null,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.reading_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.reading_modules (id) on delete cascade,
  slug text not null unique,
  title_es text not null,
  title_fr text not null,
  title_ar text not null,
  summary_es text not null,
  summary_fr text not null,
  summary_ar text not null,
  content_es text not null,
  content_fr text not null,
  content_ar text not null,
  duration_minutes integer not null default 10 check (duration_minutes > 0),
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists reading_lessons_module_idx
  on public.reading_lessons (module_id, sort_order);

create table if not exists public.reading_lesson_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles (id) on delete cascade,
  lesson_id uuid not null references public.reading_lessons (id) on delete cascade,
  status text not null check (status in ('IN_PROGRESS', 'COMPLETED')),
  progress_percentage integer not null default 0
    check (progress_percentage between 0 and 100),
  last_accessed_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reading_lesson_progress_student_lesson_key unique (student_id, lesson_id)
);

create index if not exists reading_lesson_progress_student_idx
  on public.reading_lesson_progress (student_id, last_accessed_at desc);

create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  kind text not null check (kind in ('PRACTICE', 'MOCK_EXAM')),
  title_es text not null,
  title_fr text not null,
  title_ar text not null,
  description_es text not null,
  description_fr text not null,
  description_ar text not null,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.reading_questions (
  id uuid primary key default gen_random_uuid(),
  module_id uuid references public.reading_modules (id) on delete set null,
  text_es text not null,
  text_fr text not null,
  text_ar text not null,
  explanation_es text not null,
  explanation_fr text not null,
  explanation_ar text not null,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists reading_questions_module_idx
  on public.reading_questions (module_id);

create table if not exists public.reading_question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.reading_questions (id) on delete cascade,
  text_es text not null,
  text_fr text not null,
  text_ar text not null,
  is_correct boolean not null default false,
  sort_order integer not null default 0
);

create index if not exists reading_question_options_question_idx
  on public.reading_question_options (question_id, sort_order);

create table if not exists public.test_questions (
  test_id uuid not null references public.tests (id) on delete cascade,
  question_id uuid not null references public.reading_questions (id) on delete cascade,
  sort_order integer not null default 0,
  primary key (test_id, question_id)
);

create table if not exists public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles (id) on delete cascade,
  test_id uuid not null references public.tests (id) on delete cascade,
  status text not null check (status in ('COMPLETED')),
  score integer not null check (score >= 0),
  total_questions integer not null check (total_questions > 0),
  started_at timestamptz not null default now(),
  completed_at timestamptz not null default now(),
  constraint test_attempts_score_bounds check (score <= total_questions)
);

create index if not exists test_attempts_student_idx
  on public.test_attempts (student_id, completed_at desc);
create index if not exists test_attempts_test_idx
  on public.test_attempts (test_id);

create table if not exists public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.test_attempts (id) on delete cascade,
  question_id uuid not null references public.reading_questions (id) on delete cascade,
  selected_option_id uuid not null references public.reading_question_options (id) on delete cascade,
  is_correct boolean not null,
  constraint attempt_answers_attempt_question_key unique (attempt_id, question_id)
);

create index if not exists attempt_answers_attempt_idx
  on public.attempt_answers (attempt_id);

drop trigger if exists set_reading_lesson_progress_updated_at on public.reading_lesson_progress;
create trigger set_reading_lesson_progress_updated_at
  before update on public.reading_lesson_progress
  for each row execute function public.set_content_updated_at();

drop trigger if exists set_supabase_auth_sessions_updated_at on public.supabase_auth_sessions;
create trigger set_supabase_auth_sessions_updated_at
  before update on public.supabase_auth_sessions
  for each row execute function public.set_content_updated_at();

-- Lock down every new table: the app only accesses these through the
-- server-side service-role client.
alter table public.sessions enable row level security;
alter table public.supabase_auth_sessions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.rate_limits enable row level security;
alter table public.reading_modules enable row level security;
alter table public.reading_lessons enable row level security;
alter table public.reading_lesson_progress enable row level security;
alter table public.tests enable row level security;
alter table public.reading_questions enable row level security;
alter table public.reading_question_options enable row level security;
alter table public.test_questions enable row level security;
alter table public.test_attempts enable row level security;
alter table public.attempt_answers enable row level security;

revoke all on table
  public.sessions,
  public.supabase_auth_sessions,
  public.audit_logs,
  public.rate_limits,
  public.reading_modules,
  public.reading_lessons,
  public.reading_lesson_progress,
  public.tests,
  public.reading_questions,
  public.reading_question_options,
  public.test_questions,
  public.test_attempts,
  public.attempt_answers
from public, anon, authenticated;

grant all on table
  public.sessions,
  public.supabase_auth_sessions,
  public.audit_logs,
  public.rate_limits,
  public.reading_modules,
  public.reading_lessons,
  public.reading_lesson_progress,
  public.tests,
  public.reading_questions,
  public.reading_question_options,
  public.test_questions,
  public.test_attempts,
  public.attempt_answers
to service_role;

-- ---------------------------------------------------------------------------
-- 4. Repair/bootstrap the Supabase Auth administrator and profile
-- ---------------------------------------------------------------------------

-- Supabase/GoTrue schemas differ slightly between projects and versions (for
-- example, newer projects do not have auth.users.phone_change_confirm_token).
-- Build the repair statements from the columns that actually exist so the
-- migration works on any GoTrue schema.
do $do$
declare
  token_set text;
begin
  -- Fill nullable-unsafe token columns on existing Auth rows so GoTrue can
  -- scan them. This repairs manually inserted rows that otherwise cause
  -- "Database error querying schema".
  select string_agg(format('%I = %s', d.col, d.expr), ', ')
  into token_set
  from (values
    ('instance_id', $v$coalesce(instance_id, '00000000-0000-0000-0000-000000000000'::uuid)$v$),
    ('aud', $v$coalesce(nullif(aud, ''), 'authenticated')$v$),
    ('role', $v$coalesce(nullif(role, ''), 'authenticated')$v$),
    ('confirmation_token', $v$coalesce(confirmation_token, '')$v$),
    ('recovery_token', $v$coalesce(recovery_token, '')$v$),
    ('email_change', $v$coalesce(email_change, '')$v$),
    ('email_change_token_new', $v$coalesce(email_change_token_new, '')$v$),
    ('email_change_token_current', $v$coalesce(email_change_token_current, '')$v$),
    ('reauthentication_token', $v$coalesce(reauthentication_token, '')$v$),
    ('phone_change', $v$coalesce(phone_change, '')$v$),
    ('phone_change_token', $v$coalesce(phone_change_token, '')$v$),
    ('phone_change_confirm_token', $v$coalesce(phone_change_confirm_token, '')$v$),
    ('email_change_confirm_status', $v$coalesce(email_change_confirm_status, 0)$v$),
    ('raw_app_meta_data', $v$coalesce(raw_app_meta_data, '{}'::jsonb)$v$),
    ('raw_user_meta_data', $v$coalesce(raw_user_meta_data, '{}'::jsonb)$v$),
    ('created_at', $v$coalesce(created_at, now())$v$),
    ('updated_at', $v$coalesce(updated_at, now())$v$)
  ) as d(col, expr)
  join pg_attribute a
    on a.attrelid = 'auth.users'::regclass
   and a.attname::text = d.col
   and a.attnum > 0
   and not a.attisdropped
   and a.attgenerated = '';

  if token_set is not null then
    execute 'update auth.users set ' || token_set;
  end if;
end;
$do$;

do $do$
declare
  admin_id uuid := '9b1d4c2e-7a3f-4e8b-9c6d-2f5a1b3c4d5e';
  admin_email text := 'admin@rokhsati.com';
  found_user boolean;
  set_clause text;
  insert_cols text;
  insert_vals text;
  extra_cols text;
  extra_vals text;
begin
  select exists (select 1 from auth.users where id = admin_id) into found_user;

  -- UPDATE assignments for an existing administrator Auth row (only columns
  -- present in this GoTrue schema are included).
  select string_agg(format('%I = %s', d.col, d.expr), ', ')
  into set_clause
  from (values
    ('instance_id', $v$coalesce(instance_id, '00000000-0000-0000-0000-000000000000'::uuid)$v$),
    ('aud', $v$coalesce(nullif(aud, ''), 'authenticated')$v$),
    ('role', $v$coalesce(nullif(role, ''), 'authenticated')$v$),
    ('email', $v$'admin@rokhsati.com'$v$),
    ('encrypted_password', $v$crypt('Admin@Rokhsati2026', gen_salt('bf'))$v$),
    ('email_confirmed_at', $v$coalesce(email_confirmed_at, now())$v$),
    ('confirmation_token', $v$coalesce(confirmation_token, '')$v$),
    ('email_change', $v$coalesce(email_change, '')$v$),
    ('email_change_token_new', $v$coalesce(email_change_token_new, '')$v$),
    ('email_change_token_current', $v$coalesce(email_change_token_current, '')$v$),
    ('recovery_token', $v$coalesce(recovery_token, '')$v$),
    ('reauthentication_token', $v$coalesce(reauthentication_token, '')$v$),
    ('phone_change', $v$coalesce(phone_change, '')$v$),
    ('phone_change_token', $v$coalesce(phone_change_token, '')$v$),
    ('phone_change_confirm_token', $v$coalesce(phone_change_confirm_token, '')$v$),
    ('email_change_confirm_status', $v$coalesce(email_change_confirm_status, 0)$v$),
    ('raw_app_meta_data', $v$coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'student_status', 'active')$v$),
    ('raw_user_meta_data', $v$coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', coalesce(nullif(btrim(coalesce(raw_user_meta_data ->> 'full_name', '')), ''), 'Academy Administrator'), 'preferred_language', case when raw_user_meta_data ->> 'preferred_language' in ('ar', 'es', 'fr') then raw_user_meta_data ->> 'preferred_language' else 'ar' end)$v$),
    ('updated_at', $v$now()$v$)
  ) as d(col, expr)
  join pg_attribute a
    on a.attrelid = 'auth.users'::regclass
   and a.attname::text = d.col
   and a.attnum > 0
   and not a.attisdropped
   and a.attgenerated = '';

  -- INSERT values for a missing administrator Auth row (only existing columns).
  select
    string_agg(format('%I', d.col), ', ' order by d.ord),
    string_agg(d.expr, ', ' order by d.ord)
  into insert_cols, insert_vals
  from (
    select col, expr, row_number() over (order by col) as ord
    from (values
      ('id', $v$'9b1d4c2e-7a3f-4e8b-9c6d-2f5a1b3c4d5e'::uuid$v$),
      ('instance_id', $v$'00000000-0000-0000-0000-000000000000'::uuid$v$),
      ('aud', $v$'authenticated'$v$),
      ('role', $v$'authenticated'$v$),
      ('email', $v$'admin@rokhsati.com'$v$),
      ('encrypted_password', $v$crypt('Admin@Rokhsati2026', gen_salt('bf'))$v$),
      ('email_confirmed_at', $v$now()$v$),
      ('confirmation_token', $v$''$v$),
      ('email_change', $v$''$v$),
      ('email_change_token_new', $v$''$v$),
      ('email_change_token_current', $v$''$v$),
      ('recovery_token', $v$''$v$),
      ('reauthentication_token', $v$''$v$),
      ('phone_change', $v$''$v$),
      ('phone_change_token', $v$''$v$),
      ('phone_change_confirm_token', $v$''$v$),
      ('email_change_confirm_status', $v$0$v$),
      ('raw_app_meta_data', $v$jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'student_status', 'active')$v$),
      ('raw_user_meta_data', $v$jsonb_build_object('full_name', 'Academy Administrator', 'preferred_language', 'ar')$v$),
      ('created_at', $v$now()$v$),
      ('updated_at', $v$now()$v$)
    ) as v(col, expr)
  ) d
  join pg_attribute a
    on a.attrelid = 'auth.users'::regclass
   and a.attname::text = d.col
   and a.attnum > 0
   and not a.attisdropped
   and a.attgenerated = '';

  -- Fill any other required column without a default that this GoTrue schema
  -- might have, using a type-appropriate placeholder.
  select
    string_agg(format('%I', a.attname), ', ' order by a.attnum),
    string_agg(
      case t.typname
        when 'uuid' then 'gen_random_uuid()'
        when 'text' then quote_literal('')
        when 'varchar' then quote_literal('')
        when 'bpchar' then quote_literal('')
        when 'bool' then 'false'
        when 'int2' then '0'
        when 'int4' then '0'
        when 'int8' then '0'
        when 'float4' then '0'
        when 'float8' then '0'
        when 'numeric' then '0'
        when 'jsonb' then quote_literal('{}')
        when 'json' then quote_literal('{}')
        when 'timestamptz' then 'now()'
        when 'timestamp' then 'now()'
        when 'date' then 'current_date'
        else 'null'
      end,
      ', ' order by a.attnum
    )
  into extra_cols, extra_vals
  from pg_attribute a
  join pg_type t on t.oid = a.atttypid
  where a.attrelid = 'auth.users'::regclass
    and a.attnum > 0
    and not a.attisdropped
    and a.attgenerated = ''
    and a.attidentity = ''
    and a.attnotnull
    and not a.atthasdef
    and a.attname not in (
      'id', 'instance_id', 'aud', 'role', 'email', 'encrypted_password',
      'email_confirmed_at', 'confirmation_token', 'email_change',
      'email_change_token_new', 'email_change_token_current', 'recovery_token',
      'reauthentication_token', 'phone_change', 'phone_change_token',
      'phone_change_confirm_token', 'email_change_confirm_status',
      'raw_app_meta_data', 'raw_user_meta_data', 'created_at', 'updated_at'
    );

  if extra_cols is not null then
    insert_cols := insert_cols || ', ' || extra_cols;
    insert_vals := insert_vals || ', ' || extra_vals;
  end if;

  if found_user then
    if set_clause is not null then
      execute format('update auth.users set %s where id = $1', set_clause) using admin_id;
    end if;
  else
    execute format('insert into auth.users (%s) values (%s)', insert_cols, insert_vals);
  end if;

  -- Recreate the email identity so GoTrue can resolve the account by email.
  delete from auth.identities
  where user_id = admin_id and provider = 'email';

  insert into auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  ) values (
    gen_random_uuid(),
    admin_id,
    jsonb_build_object(
      'sub', admin_id::text,
      'email', admin_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    admin_id::text,
    null,
    now(),
    now()
  );
end;
$do$;

insert into public.student_profiles (
  id,
  full_name,
  email,
  role,
  status,
  preferred_language,
  username,
  must_change_password
)
values (
  '9b1d4c2e-7a3f-4e8b-9c6d-2f5a1b3c4d5e',
  'Academy Administrator',
  'admin@rokhsati.com',
  'admin',
  'active',
  'ar',
  'admin',
  false
)
on conflict (id) do update
set
  email = excluded.email,
  role = 'admin',
  status = 'active',
  username = coalesce(nullif(btrim(public.student_profiles.username), ''), excluded.username),
  full_name = case
    when char_length(btrim(public.student_profiles.full_name)) > 0
      then public.student_profiles.full_name
    else excluded.full_name
  end,
  must_change_password = false,
  updated_at = now();
