  -- Rokhsati Fácil Academy — admin-managed courses, video lessons, progress,
  -- role-based profiles and private Storage policies.
  --
  -- Apply after 20261216000000_student_profiles.sql in the Supabase SQL editor
  -- (or with `supabase db push`).
  --
  -- Security model:
  --   * Public/student metadata reads are limited to published courses/lessons.
  --   * Only active administrators can create/modify courses and lessons. The
  --     application performs those writes on the server with the service-role
  --     key; the browser never talks to Supabase directly.
  --   * Video files live in the private `academy-videos` Storage bucket. There
  --     are no anonymous/student Storage policies. Playback requires the app's
  --     server endpoint `/api/lessons/{lessonId}/play`, which checks the opaque
  --     session, publication state, `is_free` and role before issuing a
  --     short-lived signed URL.
  --   * Lesson metadata visibility never grants playback permission.
  --   * Students can only read/write their own progress rows, and only while
  --     their profile role is `student` and status is `active`.

  -- ---------------------------------------------------------------------------
  -- 1. Profiles: add application role (never self-assigned by students)
  -- ---------------------------------------------------------------------------

  alter table public.student_profiles
    add column if not exists role text not null default 'student';

  do $$
  begin
    if not exists (
      select 1
      from pg_constraint
      where conname = 'student_profiles_role_check'
        and conrelid = 'public.student_profiles'::regclass
    ) then
      alter table public.student_profiles
        add constraint student_profiles_role_check check (role in ('admin', 'student'));
    end if;
  end;
  $$;

  comment on column public.student_profiles.role is
    'Application role: admin or student. Only service-role server code may change it; column grants exclude role.';

  -- Students can never update `role` or `status` through authenticated/anon
  -- grants. Re-assert the least-privilege grants (idempotent).
  revoke all on table public.student_profiles from public, anon, authenticated;
  grant select on table public.student_profiles to authenticated;
  grant insert (id, full_name, email, preferred_language)
    on table public.student_profiles to authenticated;
  grant update (full_name, preferred_language)
    on table public.student_profiles to authenticated;
  grant all on table public.student_profiles to service_role;

  -- ---------------------------------------------------------------------------
  -- 2. Role helper functions (security definer, fixed search_path)
  -- ---------------------------------------------------------------------------

  create or replace function public.current_app_role()
  returns text
  language sql
  stable
  security definer
  set search_path = ''
  as $$
    select p.role
    from public.student_profiles p
    where p.id = (select auth.uid())
    limit 1
  $$;

  create or replace function public.is_admin()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
  as $$
    select exists (
      select 1
      from public.student_profiles p
      where p.id = (select auth.uid())
        and p.role = 'admin'
        and p.status = 'active'
    )
  $$;

  create or replace function public.is_active_student()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
  as $$
    select exists (
      select 1
      from public.student_profiles p
      where p.id = (select auth.uid())
        and p.role = 'student'
        and p.status = 'active'
    )
  $$;

  revoke all on function public.current_app_role() from public, anon;
  revoke all on function public.is_admin() from public, anon;
  revoke all on function public.is_active_student() from public, anon;
  grant execute on function public.current_app_role() to authenticated, service_role;
  grant execute on function public.is_admin() to anon, authenticated, service_role;
  grant execute on function public.is_active_student() to authenticated, service_role;

  -- ---------------------------------------------------------------------------
  -- 3. Generic updated_at trigger
  -- ---------------------------------------------------------------------------

  create or replace function public.set_content_updated_at()
  returns trigger
  language plpgsql
  set search_path = ''
  as $$
  begin
    new.updated_at = now();
    return new;
  end;
  $$;

  revoke all on function public.set_content_updated_at() from public, anon, authenticated;

  -- ---------------------------------------------------------------------------
  -- 4. Courses
  -- ---------------------------------------------------------------------------

  create table if not exists public.courses (
    id uuid primary key default gen_random_uuid(),
    title text not null check (char_length(btrim(title)) between 2 and 160),
    description text not null default '',
    thumbnail_path text,
    language text not null default 'ar' check (language in ('ar', 'es', 'fr', 'mixed')),
    is_published boolean not null default false,
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );

  create index if not exists courses_published_order_idx
    on public.courses (is_published, sort_order, created_at);

  drop trigger if exists set_courses_updated_at on public.courses;
  create trigger set_courses_updated_at
    before update on public.courses
    for each row execute function public.set_content_updated_at();

  -- ---------------------------------------------------------------------------
  -- 5. Lessons (video metadata only; video bytes live in Storage)
  -- ---------------------------------------------------------------------------

  create table if not exists public.lessons (
    id uuid primary key default gen_random_uuid(),
    course_id uuid not null references public.courses (id) on delete cascade,
    title text not null check (char_length(btrim(title)) between 2 and 160),
    description text not null default '',
    lesson_order integer not null default 0 check (lesson_order >= 0),
    video_storage_path text,
    video_mime_type text check (
      video_mime_type is null or video_mime_type in ('video/mp4', 'video/webm')
    ),
    video_size_bytes bigint check (video_size_bytes is null or video_size_bytes > 0),
    video_original_name text,
    video_upload_status text not null default 'missing'
      check (video_upload_status in ('missing', 'ready')),
    thumbnail_path text,
    duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
    is_free boolean not null default false,
    is_published boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint lessons_published_requires_video check (
      not is_published
      or (video_upload_status = 'ready' and video_storage_path is not null)
    ),
    constraint lessons_video_status_consistent check (
      (video_upload_status = 'ready') = (video_storage_path is not null)
    )
  );

  create index if not exists lessons_course_order_idx
    on public.lessons (course_id, lesson_order, created_at);

  create index if not exists lessons_published_idx
    on public.lessons (is_published, course_id, lesson_order);

  create unique index if not exists lessons_video_storage_path_key
    on public.lessons (video_storage_path)
    where video_storage_path is not null;

  drop trigger if exists set_lessons_updated_at on public.lessons;
  create trigger set_lessons_updated_at
    before update on public.lessons
    for each row execute function public.set_content_updated_at();

  -- ---------------------------------------------------------------------------
  -- 6. Lesson progress (one row per student + lesson, never shared)
  -- ---------------------------------------------------------------------------

  create table if not exists public.lesson_progress (
    id uuid primary key default gen_random_uuid(),
    student_id uuid not null references public.student_profiles (id) on delete cascade,
    lesson_id uuid not null references public.lessons (id) on delete cascade,
    watched_seconds integer not null default 0 check (watched_seconds >= 0),
    completed boolean not null default false,
    last_watched_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint lesson_progress_student_lesson_key unique (student_id, lesson_id)
  );

  create index if not exists lesson_progress_student_updated_idx
    on public.lesson_progress (student_id, last_watched_at desc);

  create index if not exists lesson_progress_lesson_idx
    on public.lesson_progress (lesson_id);

  drop trigger if exists set_lesson_progress_updated_at on public.lesson_progress;
  create trigger set_lesson_progress_updated_at
    before update on public.lesson_progress
    for each row execute function public.set_content_updated_at();

  -- ---------------------------------------------------------------------------
  -- 7. Row Level Security — profiles
  -- ---------------------------------------------------------------------------

  alter table public.student_profiles enable row level security;

  drop policy if exists "Admins can read all profiles" on public.student_profiles;
  create policy "Admins can read all profiles"
    on public.student_profiles
    for select
    to authenticated
    using (public.is_admin());

  drop policy if exists "Admins can update profiles" on public.student_profiles;
  create policy "Admins can update profiles"
    on public.student_profiles
    for update
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

  -- ---------------------------------------------------------------------------
  -- 8. Row Level Security — courses
  -- ---------------------------------------------------------------------------

  alter table public.courses enable row level security;
  revoke all on table public.courses from public, anon, authenticated;
  grant select on table public.courses to anon, authenticated;
  grant insert, update, delete on table public.courses to authenticated;
  grant all on table public.courses to service_role;

  drop policy if exists "Anyone can read published courses" on public.courses;
  create policy "Anyone can read published courses"
    on public.courses
    for select
    to anon, authenticated
    using (is_published = true or public.is_admin());

  drop policy if exists "Admins can insert courses" on public.courses;
  create policy "Admins can insert courses"
    on public.courses
    for insert
    to authenticated
    with check (public.is_admin());

  drop policy if exists "Admins can update courses" on public.courses;
  create policy "Admins can update courses"
    on public.courses
    for update
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

  drop policy if exists "Admins can delete courses" on public.courses;
  create policy "Admins can delete courses"
    on public.courses
    for delete
    to authenticated
    using (public.is_admin());

  -- ---------------------------------------------------------------------------
  -- 9. Row Level Security — lessons
  -- ---------------------------------------------------------------------------

  alter table public.lessons enable row level security;
  revoke all on table public.lessons from public, anon, authenticated;
  grant select on table public.lessons to anon, authenticated;
  grant insert, update, delete on table public.lessons to authenticated;
  grant all on table public.lessons to service_role;

  drop policy if exists "Published lessons in published courses are readable" on public.lessons;
  create policy "Published lessons in published courses are readable"
    on public.lessons
    for select
    to anon, authenticated
    using (
      public.is_admin()
      or (
        is_published = true
        and exists (
          select 1
          from public.courses c
          where c.id = lessons.course_id
            and c.is_published = true
        )
      )
    );

  drop policy if exists "Admins can insert lessons" on public.lessons;
  create policy "Admins can insert lessons"
    on public.lessons
    for insert
    to authenticated
    with check (public.is_admin());

  drop policy if exists "Admins can update lessons" on public.lessons;
  create policy "Admins can update lessons"
    on public.lessons
    for update
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

  drop policy if exists "Admins can delete lessons" on public.lessons;
  create policy "Admins can delete lessons"
    on public.lessons
    for delete
    to authenticated
    using (public.is_admin());

  -- Metadata visibility never authorizes video playback. Playback is authorized
  -- by the application's server endpoint before a signed URL is issued.

  -- ---------------------------------------------------------------------------
  -- 10. Row Level Security — lesson progress (students only, own rows only)
  -- ---------------------------------------------------------------------------

  alter table public.lesson_progress enable row level security;
  revoke all on table public.lesson_progress from public, anon, authenticated;
  grant select, insert, update on table public.lesson_progress to authenticated;
  grant all on table public.lesson_progress to service_role;

  drop policy if exists "Students read their own lesson progress" on public.lesson_progress;
  create policy "Students read their own lesson progress"
    on public.lesson_progress
    for select
    to authenticated
    using (
      student_id = (select auth.uid())
      and public.is_active_student()
    );

  drop policy if exists "Admins can read all lesson progress" on public.lesson_progress;
  create policy "Admins can read all lesson progress"
    on public.lesson_progress
    for select
    to authenticated
    using (public.is_admin());

  drop policy if exists "Students insert their own lesson progress" on public.lesson_progress;
  create policy "Students insert their own lesson progress"
    on public.lesson_progress
    for insert
    to authenticated
    with check (
      student_id = (select auth.uid())
      and public.is_active_student()
      and exists (
        select 1
        from public.lessons l
        join public.courses c on c.id = l.course_id
        where l.id = lesson_id
          and l.is_published = true
          and c.is_published = true
      )
    );

  drop policy if exists "Students update their own lesson progress" on public.lesson_progress;
  create policy "Students update their own lesson progress"
    on public.lesson_progress
    for update
    to authenticated
    using (
      student_id = (select auth.uid())
      and public.is_active_student()
    )
    with check (
      student_id = (select auth.uid())
      and public.is_active_student()
      and exists (
        select 1
        from public.lessons l
        join public.courses c on c.id = l.course_id
        where l.id = lesson_id
          and l.is_published = true
          and c.is_published = true
      )
    );

  -- ---------------------------------------------------------------------------
  -- 11. Private Storage bucket and policies
  -- ---------------------------------------------------------------------------

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'academy-videos',
    'academy-videos',
    false,
    52428800,
    array['video/mp4', 'video/webm', 'image/png', 'image/jpeg', 'image/webp']
  )
  on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

  -- Never make the bucket public. The application server uploads/replaces/removes
  -- objects with the service-role key and signs playback URLs only after its own
  -- authorization check. Direct anonymous/student access stays denied; admin
  -- policies exist only so an authenticated admin JWT remains scoped by RLS too.
  drop policy if exists "Admins manage academy videos" on storage.objects;
  create policy "Admins manage academy videos"
    on storage.objects
    for all
    to authenticated
    using (bucket_id = 'academy-videos' and public.is_admin())
    with check (bucket_id = 'academy-videos' and public.is_admin());
