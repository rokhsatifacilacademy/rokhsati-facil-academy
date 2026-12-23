-- Voice Messages & STT Transcription Pipeline
-- Creates `public.voice_messages`, RLS policies, and the `voice-messages` storage bucket.

create table if not exists public.voice_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  country_code text not null default 'MA',
  country_label text not null default 'Maroc',
  category_label text not null default 'Permis A',
  last_seen_at timestamptz not null default now(),
  audio_path text not null,
  duration_seconds numeric,
  transcript_text text,
  transcript_language text,
  transcript_segments jsonb,
  transcript_status text not null default 'pending'
    check (transcript_status in ('pending', 'processing', 'completed', 'failed')),
  transcript_error text,
  created_at timestamptz not null default now()
);

create index if not exists voice_messages_user_created_idx
  on public.voice_messages (user_id, created_at desc);

alter table public.voice_messages enable row level security;

drop policy if exists "Users can view their own voice messages" on public.voice_messages;
create policy "Users can view their own voice messages"
  on public.voice_messages
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Users can insert their own voice messages" on public.voice_messages;
create policy "Users can insert their own voice messages"
  on public.voice_messages
  for insert
  to authenticated
  with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "Users can update their own voice messages" on public.voice_messages;
create policy "Users can update their own voice messages"
  on public.voice_messages
  for update
  to authenticated
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

-- Enable Realtime for live transcription status updates
alter publication supabase_realtime add table public.voice_messages;

-- Private storage bucket for voice messages
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-messages',
  'voice-messages',
  false,
  26214400,
  array['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/ogg', 'audio/webm', 'audio/x-m4a']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Authenticated users can read own voice-messages" on storage.objects;
create policy "Authenticated users can read own voice-messages"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'voice-messages'
    and (auth.uid()::text = (storage.foldername(name))[1] or public.is_admin())
  );

drop policy if exists "Authenticated users can upload own voice-messages" on storage.objects;
create policy "Authenticated users can upload own voice-messages"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'voice-messages'
    and (auth.uid()::text = (storage.foldername(name))[1] or public.is_admin())
  );
