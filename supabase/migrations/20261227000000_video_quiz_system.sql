-- Rokhsati Fácil Academy — video-first lessons and per-video QCM system.
--
-- Apply after 20261226000001_units_code.sql in the Supabase SQL editor
-- (or with `supabase db push`).
--
-- Security model:
--   * Video metadata of published lessons in published courses is readable by
--     everyone; the storage path is never handed to the browser directly.
--     Playback requires `/api/videos/{videoId}/play`, which authorizes the
--     viewer against the parent lesson before issuing a short-lived signed URL.
--   * Students may only read/write their own video progress, quiz attempts and
--     answers, and only while their profile role is `student` and status is
--     `active`. Scores are always computed server-side; students can never
--     write their own score or read `question_options.is_correct`.
--   * Only active administrators (`public.is_admin()`) may insert, update or
--     delete videos, progress, attempts and answers.
--   * `question_options.is_correct` is withheld from `authenticated`/`anon`
--     through column-level grants so students cannot retrieve correct answers
--     before submitting.

-- ---------------------------------------------------------------------------
-- 1. Lessons: add a stable, unique slug for the student video lesson page
-- ---------------------------------------------------------------------------

alter table public.lessons
  add column if not exists slug text;

create unique index if not exists lessons_slug_key
  on public.lessons (slug)
  where slug is not null;

comment on column public.lessons.slug is
  'Public-facing lesson slug used by the student video lesson page.';

-- ---------------------------------------------------------------------------
-- 2. Videos: one or more videos per lesson, administrator-ordered
-- ---------------------------------------------------------------------------

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 160),
  description text not null default '',
  video_storage_path text,
  video_mime_type text check (
    video_mime_type is null or video_mime_type in ('video/mp4', 'video/webm')
  ),
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
  position integer not null default 0 check (position >= 0),
  is_active boolean not null default true,
  passing_score integer not null default 70 check (passing_score between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists videos_storage_path_key
  on public.videos (video_storage_path)
  where video_storage_path is not null;

create index if not exists videos_lesson_position_idx
  on public.videos (lesson_id, position, created_at);

create index if not exists videos_lesson_active_idx
  on public.videos (lesson_id, is_active, position);

drop trigger if exists set_videos_updated_at on public.videos;
create trigger set_videos_updated_at
  before update on public.videos
  for each row execute function public.set_content_updated_at();

comment on table public.videos is
  'Videos belonging to a lesson, ordered by position. Video bytes live in the private academy-videos bucket.';
comment on column public.videos.passing_score is
  'Minimum percentage of correct answers required to pass the video quiz.';

-- ---------------------------------------------------------------------------
-- 3. Questions: associate with a video (and keep legacy lesson link)
-- ---------------------------------------------------------------------------

alter table public.questions
  add column if not exists video_id uuid references public.videos (id) on delete set null;

alter table public.questions
  add column if not exists position integer not null default 0 check (position >= 0);

alter table public.questions
  add column if not exists correction_video_path text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'questions_video_or_lesson_required'
      and conrelid = 'public.questions'::regclass
  ) then
    alter table public.questions
      add constraint questions_video_or_lesson_required
        check (lesson_id is not null or video_id is not null);
  end if;
end $$;

create index if not exists questions_video_idx
  on public.questions (video_id, position, created_at);

drop trigger if exists set_questions_updated_at on public.questions;
create trigger set_questions_updated_at
  before update on public.questions
  for each row execute function public.set_content_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Video progress: one row per student + video
-- ---------------------------------------------------------------------------

create table if not exists public.video_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  last_position integer not null default 0 check (last_position >= 0),
  watched_seconds integer not null default 0 check (watched_seconds >= 0),
  completed boolean not null default false,
  completed_at timestamptz,
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint video_progress_student_video_key unique (student_id, video_id)
);

create index if not exists video_progress_student_updated_idx
  on public.video_progress (student_id, updated_at desc);

create index if not exists video_progress_video_idx
  on public.video_progress (video_id);

drop trigger if exists set_video_progress_updated_at on public.video_progress;
create trigger set_video_progress_updated_at
  before update on public.video_progress
  for each row execute function public.set_content_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Video quiz attempts: one attempt per student + video
-- ---------------------------------------------------------------------------

create table if not exists public.video_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles (id) on delete cascade,
  video_id uuid not null references public.videos (id) on delete cascade,
  score integer not null check (score >= 0),
  total_questions integer not null check (total_questions > 0),
  passed boolean not null default false,
  completed_at timestamptz not null default now(),
  constraint video_quiz_attempts_score_bounds check (score <= total_questions)
);

create index if not exists video_quiz_attempts_student_idx
  on public.video_quiz_attempts (student_id, completed_at desc);

create index if not exists video_quiz_attempts_video_idx
  on public.video_quiz_attempts (video_id, completed_at desc);

-- ---------------------------------------------------------------------------
-- 6. Student answers: one row per attempt + question
-- ---------------------------------------------------------------------------

create table if not exists public.student_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.video_quiz_attempts (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  selected_answer_id uuid not null references public.question_options (id) on delete cascade,
  is_correct boolean not null,
  constraint student_answers_attempt_question_key unique (attempt_id, question_id)
);

create index if not exists student_answers_attempt_idx
  on public.student_answers (attempt_id);

create index if not exists student_answers_question_idx
  on public.student_answers (question_id);

-- ---------------------------------------------------------------------------
-- 7. Grants and Row Level Security
-- ---------------------------------------------------------------------------

alter table public.videos enable row level security;
revoke all on table public.videos from public, anon, authenticated;
grant select on table public.videos to anon, authenticated;
grant insert, update, delete on table public.videos to authenticated;
grant all on table public.videos to service_role;

drop policy if exists "Videos of published lessons are readable" on public.videos;
create policy "Videos of published lessons are readable"
  on public.videos
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.lessons l
      join public.courses c on c.id = l.course_id
      where l.id = videos.lesson_id
        and l.is_published = true
        and c.is_published = true
    )
  );

drop policy if exists "Admins can insert videos" on public.videos;
create policy "Admins can insert videos"
  on public.videos
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update videos" on public.videos;
create policy "Admins can update videos"
  on public.videos
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete videos" on public.videos;
create policy "Admins can delete videos"
  on public.videos
  for delete
  to authenticated
  using (public.is_admin());

alter table public.video_progress enable row level security;
revoke all on table public.video_progress from public, anon, authenticated;
grant select, insert, update on table public.video_progress to authenticated;
grant all on table public.video_progress to service_role;

drop policy if exists "Students read their own video progress" on public.video_progress;
create policy "Students read their own video progress"
  on public.video_progress
  for select
  to authenticated
  using (
    student_id = (select auth.uid())
    and public.is_active_student()
  );

drop policy if exists "Admins can read all video progress" on public.video_progress;
create policy "Admins can read all video progress"
  on public.video_progress
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Students insert their own video progress" on public.video_progress;
create policy "Students insert their own video progress"
  on public.video_progress
  for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and public.is_active_student()
    and exists (
      select 1
      from public.videos v
      join public.lessons l on l.id = v.lesson_id
      join public.courses c on c.id = l.course_id
      where v.id = video_id
        and l.is_published = true
        and c.is_published = true
    )
  );

drop policy if exists "Students update their own video progress" on public.video_progress;
create policy "Students update their own video progress"
  on public.video_progress
  for update
  to authenticated
  using (
    student_id = (select auth.uid())
    and public.is_active_student()
  )
  with check (
    student_id = (select auth.uid())
    and public.is_active_student()
  );

alter table public.video_quiz_attempts enable row level security;
revoke all on table public.video_quiz_attempts from public, anon, authenticated;
grant select, insert on table public.video_quiz_attempts to authenticated;
grant all on table public.video_quiz_attempts to service_role;

drop policy if exists "Students read their own video quiz attempts" on public.video_quiz_attempts;
create policy "Students read their own video quiz attempts"
  on public.video_quiz_attempts
  for select
  to authenticated
  using (
    student_id = (select auth.uid())
    and public.is_active_student()
  );

drop policy if exists "Admins can read all video quiz attempts" on public.video_quiz_attempts;
create policy "Admins can read all video quiz attempts"
  on public.video_quiz_attempts
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Students insert their own video quiz attempts" on public.video_quiz_attempts;
create policy "Students insert their own video quiz attempts"
  on public.video_quiz_attempts
  for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and public.is_active_student()
    and exists (
      select 1
      from public.videos v
      join public.lessons l on l.id = v.lesson_id
      join public.courses c on c.id = l.course_id
      where v.id = video_id
        and l.is_published = true
        and c.is_published = true
    )
  );

drop policy if exists "Admins can delete video quiz attempts" on public.video_quiz_attempts;
create policy "Admins can delete video quiz attempts"
  on public.video_quiz_attempts
  for delete
  to authenticated
  using (public.is_admin());

alter table public.student_answers enable row level security;
revoke all on table public.student_answers from public, anon, authenticated;
grant select, insert on table public.student_answers to authenticated;
grant all on table public.student_answers to service_role;

drop policy if exists "Students read their own student answers" on public.student_answers;
create policy "Students read their own student answers"
  on public.student_answers
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.video_quiz_attempts a
      where a.id = student_answers.attempt_id
        and a.student_id = (select auth.uid())
        and public.is_active_student()
    )
  );

drop policy if exists "Admins can read all student answers" on public.student_answers;
create policy "Admins can read all student answers"
  on public.student_answers
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Students insert their own student answers" on public.student_answers;
create policy "Students insert their own student answers"
  on public.student_answers
  for insert
  to authenticated
  with check (
    public.is_active_student()
    and exists (
      select 1
      from public.video_quiz_attempts a
      where a.id = student_answers.attempt_id
        and a.student_id = (select auth.uid())
    )
  );

drop policy if exists "Admins can delete student answers" on public.student_answers;
create policy "Admins can delete student answers" on public.student_answers
  for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 8. Tighten question_options: hide `is_correct` from students/anonymouse
-- ---------------------------------------------------------------------------

revoke all on table public.question_options from public, anon, authenticated;
grant select (id, question_id, text, sort_order) on table public.question_options to authenticated;
grant all on table public.question_options to service_role;

-- The existing row-level policy "Options of published questions are readable"
-- continues to gate which rows are visible; the column grant above prevents
-- `authenticated`/`anon` from ever reading `is_correct`.
