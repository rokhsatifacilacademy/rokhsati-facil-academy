-- Rokhsati Fácil Academy — audio student reviews (testimonials).
--
-- Apply after 20261219000000_supabase_only_app.sql in the Supabase SQL editor
-- (or with `supabase db push`).
--
-- Security model:
--   * Published reviews are readable by everyone (public testimonial carousel).
--   * Only active administrators may insert, update or delete reviews.
--   * Audio files live in the private `academy-audio` Storage bucket; playback
--     URLs are short-lived signed URLs issued by the application server after
--     its own authorization check. The bucket is never public.

create table if not exists public.audio_reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  nationality text not null check (char_length(btrim(nationality)) between 2 and 80),
  country_code char(2) not null,
  permit_type text not null check (permit_type in ('A', 'A1', 'B', 'C', 'D', 'EB', 'EC')),
  audio_storage_path text not null check (char_length(btrim(audio_storage_path)) > 0),
  audio_mime_type text not null check (audio_mime_type in ('audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/ogg', 'audio/webm')),
  audio_size_bytes bigint not null check (audio_size_bytes > 0),
  audio_original_name text,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  transcript text check (char_length(btrim(coalesce(transcript, ''))) <= 500),
  card_theme text check (card_theme in ('primary', 'accent', 'secondary')),
  is_published boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists audio_reviews_published_order_idx
  on public.audio_reviews (is_published, display_order asc, created_at asc);

drop trigger if exists set_audio_reviews_updated_at on public.audio_reviews;
create trigger set_audio_reviews_updated_at
  before update on public.audio_reviews
  for each row execute function public.set_content_updated_at();

alter table public.audio_reviews enable row level security;
revoke all on table public.audio_reviews from public, anon, authenticated;
grant select on table public.audio_reviews to anon, authenticated;
grant all on table public.audio_reviews to service_role;

drop policy if exists "Published audio reviews are readable" on public.audio_reviews;
create policy "Published audio reviews are readable"
  on public.audio_reviews
  for select
  to anon, authenticated
  using (is_published = true or public.is_admin());

drop policy if exists "Admins can insert audio reviews" on public.audio_reviews;
create policy "Admins can insert audio reviews"
  on public.audio_reviews
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update audio reviews" on public.audio_reviews;
create policy "Admins can update audio reviews"
  on public.audio_reviews
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete audio reviews" on public.audio_reviews;
create policy "Admins can delete audio reviews"
  on public.audio_reviews
  for delete
  to authenticated
  using (public.is_admin());

-- Private Storage bucket for audio review files. Never public: playback
-- requires the app's server endpoint `/api/audio-reviews/{reviewId}/play`,
-- which checks publication state before issuing a short-lived signed URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academy-audio',
  'academy-audio',
  false,
  20971520,
  array['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/ogg', 'audio/webm']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins manage academy audio" on storage.objects;
create policy "Admins manage academy audio"
  on storage.objects
  for all
  to authenticated
  using (bucket_id = 'academy-audio' and public.is_admin())
  with check (bucket_id = 'academy-audio' and public.is_admin());
