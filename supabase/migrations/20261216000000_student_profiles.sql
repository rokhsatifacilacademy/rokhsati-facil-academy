-- Rokhsati Fácil Academy — student profiles linked to Supabase Auth.
--
-- Run this migration in the Supabase SQL editor (or with `supabase db push`)
-- before enabling Supabase-backed student accounts in the app.
--
-- Security model:
--   * Each profile row is keyed by the Supabase Auth user id.
--   * The trigger creates the profile row when an auth user is created.
--   * RLS allows authenticated students to access only their own row.
--   * Column grants prevent students from changing privileged fields
--     (`status`, `email`, `created_at`); those are managed server-side.
--   * The server uses SUPABASE_SECRET_KEY only in server code to provision
--     students and synchronize status. That key must never reach the browser.

create table if not exists public.student_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) > 0),
  email text not null,
  created_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  preferred_language text not null default 'es' check (preferred_language in ('ar', 'es', 'fr')),
  updated_at timestamptz not null default now()
);

comment on table public.student_profiles is
  'Student account profiles keyed by Supabase Auth user id for Rokhsati Fácil Academy.';

create unique index if not exists student_profiles_email_lower_key
  on public.student_profiles (lower(email));

create or replace function public.set_student_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_student_profile_updated_at on public.student_profiles;
create trigger set_student_profile_updated_at
  before update on public.student_profiles
  for each row execute function public.set_student_profile_updated_at();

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
  -- the academy start as pending until the local activation switch is set.
  raw_status := new.raw_app_meta_data ->> 'student_status';
  resolved_status := case
    when raw_status in ('active', 'pending', 'suspended') then raw_status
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
revoke all on function public.set_student_profile_updated_at() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_student_profile on auth.users;
create trigger on_auth_user_created_student_profile
  after insert on auth.users
  for each row execute function public.handle_new_student_profile();

-- Backfill profiles for Supabase Auth users that existed before this migration.
insert into public.student_profiles (id, full_name, email, status, preferred_language)
select
  u.id,
  coalesce(
    nullif(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'Student'
  ),
  coalesce(u.email, ''),
  case
    when u.raw_app_meta_data ->> 'student_status' in ('active', 'pending', 'suspended')
      then u.raw_app_meta_data ->> 'student_status'
    else 'active'
  end,
  case
    when u.raw_user_meta_data ->> 'preferred_language' in ('ar', 'es', 'fr')
      then u.raw_user_meta_data ->> 'preferred_language'
    else 'es'
  end
from auth.users u
on conflict do nothing;

alter table public.student_profiles enable row level security;

revoke all on table public.student_profiles from public, anon, authenticated;

grant select on table public.student_profiles to authenticated;
grant insert (id, full_name, email, preferred_language)
  on table public.student_profiles to authenticated;
grant update (full_name, preferred_language)
  on table public.student_profiles to authenticated;
grant all on table public.student_profiles to service_role;

drop policy if exists "Students can read their own profile" on public.student_profiles;
create policy "Students can read their own profile"
  on public.student_profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Students can insert their own profile" on public.student_profiles;
create policy "Students can insert their own profile"
  on public.student_profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Students can update their own profile" on public.student_profiles;
create policy "Students can update their own profile"
  on public.student_profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
