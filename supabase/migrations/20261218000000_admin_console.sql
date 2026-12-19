-- Rokhsati Fácil Academy — admin console content tables, RLS and policies.
--
-- Apply after 20261217000000_lessons_content.sql in the Supabase SQL editor
-- (or with `supabase db push`).
--
-- Security model:
--   * The application's operational data layer is SQLite (server-only). These
--     Supabase mirror tables keep the public schema and RLS surface complete so
--     no exposed table can be read or written without an explicit policy.
--   * Public/anon reads are limited to published content (units, vocabulary,
--     questions and options of published questions, published quizzes and
--     published/available simulations in published courses/lessons).
--   * Only active administrators (`public.is_admin()`) may insert, update or
--     delete management tables. Roles and statuses on `student_profiles` can
--     never be changed through these policies.
--   * Students may only read/insert their own quiz and simulation attempts,
--     and only while they are an active student. Scores are always computed
--     server-side by the application; the mirror treats attempt rows as
--     append-only for students.
--   * Notifications are admin-only. Settings and website content are readable
--     (public website) and admin-writable.
--   * Question images, course thumbnails and lesson media live in the private
--     `academy-videos` Storage bucket; the existing "Admins manage academy
--     videos" policy already scopes all object writes to admins, and the app
--     issues short-lived signed URLs only after its own authorization checks.

-- ---------------------------------------------------------------------------
-- 1. Units and lesson structure columns (additive, idempotent)
-- ---------------------------------------------------------------------------

create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 160),
  description text not null default '',
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists units_course_order_idx
  on public.units (course_id, sort_order, created_at);

drop trigger if exists set_units_updated_at on public.units;
create trigger set_units_updated_at
  before update on public.units
  for each row execute function public.set_content_updated_at();

alter table public.lessons
  add column if not exists unit_id uuid references public.units (id) on delete set null;

alter table public.lessons
  add column if not exists section_vocabulary boolean not null default true;
alter table public.lessons
  add column if not exists section_vocab_test boolean not null default true;
alter table public.lessons
  add column if not exists section_video boolean not null default true;
alter table public.lessons
  add column if not exists section_quiz boolean not null default true;
alter table public.lessons
  add column if not exists section_exam boolean not null default true;

create index if not exists lessons_unit_idx on public.lessons (unit_id);

-- ---------------------------------------------------------------------------
-- 2. Vocabulary
-- ---------------------------------------------------------------------------

create table if not exists public.vocabulary (
  id uuid primary key default gen_random_uuid(),
  spanish text not null check (char_length(btrim(spanish)) between 1 and 200),
  darija text not null check (char_length(btrim(darija)) between 1 and 300),
  french text not null default '',
  category text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vocabulary_spanish_idx on public.vocabulary (spanish);

drop trigger if exists set_vocabulary_updated_at on public.vocabulary;
create trigger set_vocabulary_updated_at
  before update on public.vocabulary
  for each row execute function public.set_content_updated_at();

create table if not exists public.lesson_vocabulary (
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  vocabulary_id uuid not null references public.vocabulary (id) on delete cascade,
  primary key (lesson_id, vocabulary_id)
);

create index if not exists lesson_vocabulary_word_idx
  on public.lesson_vocabulary (vocabulary_id);

-- ---------------------------------------------------------------------------
-- 3. Questions & options
-- ---------------------------------------------------------------------------

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid references public.lessons (id) on delete set null,
  question_type text not null default 'single'
    check (question_type in ('single', 'multiple')),
  prompt text not null check (char_length(btrim(prompt)) between 2 and 1000),
  explanation_darija text not null default '',
  explanation_spanish text not null default '',
  category text not null default '',
  difficulty text not null default 'medium'
    check (difficulty in ('easy', 'medium', 'hard')),
  image_path text,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists questions_lesson_idx on public.questions (lesson_id);
create index if not exists questions_category_idx on public.questions (category, difficulty);

drop trigger if exists set_questions_updated_at on public.questions;
create trigger set_questions_updated_at
  before update on public.questions
  for each row execute function public.set_content_updated_at();

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 500),
  is_correct boolean not null default false,
  sort_order integer not null default 0
);

create index if not exists question_options_question_idx
  on public.question_options (question_id, sort_order);

-- ---------------------------------------------------------------------------
-- 4. Quizzes
-- ---------------------------------------------------------------------------

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  description text not null default '',
  lesson_id uuid references public.lessons (id) on delete set null,
  passing_score integer not null default 70 check (passing_score between 0 and 100),
  question_count integer not null default 0 check (question_count between 0 and 500),
  time_limit_minutes integer not null default 10 check (time_limit_minutes between 0 and 600),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists quizzes_lesson_idx on public.quizzes (lesson_id, is_published);

drop trigger if exists set_quizzes_updated_at on public.quizzes;
create trigger set_quizzes_updated_at
  before update on public.quizzes
  for each row execute function public.set_content_updated_at();

create table if not exists public.quiz_questions (
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  sort_order integer not null default 0,
  primary key (quiz_id, question_id)
);

create index if not exists quiz_questions_question_idx
  on public.quiz_questions (question_id);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  student_id uuid not null references public.student_profiles (id) on delete cascade,
  score integer not null check (score >= 0),
  total_questions integer not null check (total_questions > 0),
  mistakes integer not null default 0 check (mistakes >= 0),
  passed boolean not null default false,
  completed_at timestamptz not null default now(),
  constraint quiz_attempts_score_bounds check (score <= total_questions)
);

create index if not exists quiz_attempts_student_idx
  on public.quiz_attempts (student_id, completed_at desc);
create index if not exists quiz_attempts_quiz_idx
  on public.quiz_attempts (quiz_id, completed_at desc);

-- ---------------------------------------------------------------------------
-- 5. DGT-style exam simulations (unofficial practice simulations)
-- ---------------------------------------------------------------------------

create table if not exists public.simulations (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  description text not null default '',
  question_count integer not null default 30 check (question_count between 1 and 200),
  duration_minutes integer not null default 30 check (duration_minutes between 1 and 300),
  passing_score integer not null default 70 check (passing_score between 0 and 100),
  is_published boolean not null default false,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists set_simulations_updated_at on public.simulations;
create trigger set_simulations_updated_at
  before update on public.simulations
  for each row execute function public.set_content_updated_at();

create table if not exists public.simulation_questions (
  simulation_id uuid not null references public.simulations (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  sort_order integer not null default 0,
  primary key (simulation_id, question_id)
);

create index if not exists simulation_questions_question_idx
  on public.simulation_questions (question_id);

create table if not exists public.simulation_attempts (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references public.simulations (id) on delete cascade,
  student_id uuid not null references public.student_profiles (id) on delete cascade,
  score integer not null check (score >= 0),
  total_questions integer not null check (total_questions > 0),
  mistakes integer not null default 0 check (mistakes >= 0),
  passed boolean not null default false,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  answers_json jsonb,
  completed_at timestamptz not null default now(),
  constraint simulation_attempts_score_bounds check (score <= total_questions)
);

create index if not exists simulation_attempts_student_idx
  on public.simulation_attempts (student_id, completed_at desc);
create index if not exists simulation_attempts_simulation_idx
  on public.simulation_attempts (simulation_id, completed_at desc);

-- ---------------------------------------------------------------------------
-- 6. Admin notifications, settings and website content
-- ---------------------------------------------------------------------------

create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('registration', 'pending', 'activity', 'system', 'exam')),
  title text not null,
  message text not null default '',
  entity_type text,
  entity_id text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists admin_notifications_created_idx
  on public.admin_notifications (created_at desc);
create index if not exists admin_notifications_unread_idx
  on public.admin_notifications (is_read, created_at desc);

create table if not exists public.academy_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_content (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 7. Row Level Security — units
-- ---------------------------------------------------------------------------

alter table public.units enable row level security;
revoke all on table public.units from public, anon, authenticated;
grant select on table public.units to anon, authenticated;
grant insert, update, delete on table public.units to authenticated;
grant all on table public.units to service_role;

drop policy if exists "Published units are readable" on public.units;
create policy "Published units are readable"
  on public.units
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or (
      is_published = true
      and exists (
        select 1 from public.courses c
        where c.id = units.course_id and c.is_published = true
      )
    )
  );

drop policy if exists "Admins can insert units" on public.units;
create policy "Admins can insert units"
  on public.units for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update units" on public.units;
create policy "Admins can update units"
  on public.units for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete units" on public.units;
create policy "Admins can delete units"
  on public.units for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 8. Row Level Security — vocabulary
-- ---------------------------------------------------------------------------

alter table public.vocabulary enable row level security;
revoke all on table public.vocabulary from public, anon, authenticated;
grant select on table public.vocabulary to anon, authenticated;
grant insert, update, delete on table public.vocabulary to authenticated;
grant all on table public.vocabulary to service_role;

drop policy if exists "Vocabulary of published lessons is readable" on public.vocabulary;
create policy "Vocabulary of published lessons is readable"
  on public.vocabulary
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.lesson_vocabulary lv
      join public.lessons l on l.id = lv.lesson_id
      join public.courses c on c.id = l.course_id
      where lv.vocabulary_id = vocabulary.id
        and l.is_published = true
        and l.section_vocabulary = true
        and c.is_published = true
    )
  );

drop policy if exists "Admins can insert vocabulary" on public.vocabulary;
create policy "Admins can insert vocabulary"
  on public.vocabulary for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update vocabulary" on public.vocabulary;
create policy "Admins can update vocabulary"
  on public.vocabulary for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete vocabulary" on public.vocabulary;
create policy "Admins can delete vocabulary"
  on public.vocabulary for delete to authenticated
  using (public.is_admin());

alter table public.lesson_vocabulary enable row level security;
revoke all on table public.lesson_vocabulary from public, anon, authenticated;
grant select on table public.lesson_vocabulary to anon, authenticated;
grant insert, update, delete on table public.lesson_vocabulary to authenticated;
grant all on table public.lesson_vocabulary to service_role;

drop policy if exists "Lesson vocabulary of published lessons is readable" on public.lesson_vocabulary;
create policy "Lesson vocabulary of published lessons is readable"
  on public.lesson_vocabulary
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.lessons l
      join public.courses c on c.id = l.course_id
      where l.id = lesson_vocabulary.lesson_id
        and l.is_published = true
        and l.section_vocabulary = true
        and c.is_published = true
    )
  );

drop policy if exists "Admins can insert lesson vocabulary" on public.lesson_vocabulary;
create policy "Admins can insert lesson vocabulary"
  on public.lesson_vocabulary for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update lesson vocabulary" on public.lesson_vocabulary;
create policy "Admins can update lesson vocabulary"
  on public.lesson_vocabulary for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete lesson vocabulary" on public.lesson_vocabulary;
create policy "Admins can delete lesson vocabulary"
  on public.lesson_vocabulary for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 9. Row Level Security — questions & options
-- ---------------------------------------------------------------------------

alter table public.questions enable row level security;
revoke all on table public.questions from public, anon, authenticated;
grant select on table public.questions to anon, authenticated;
grant insert, update, delete on table public.questions to authenticated;
grant all on table public.questions to service_role;

drop policy if exists "Published questions are readable" on public.questions;
create policy "Published questions are readable"
  on public.questions
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or (
      is_published = true
      and (
        lesson_id is null
        or exists (
          select 1
          from public.lessons l
          join public.courses c on c.id = l.course_id
          where l.id = questions.lesson_id
            and l.is_published = true
            and c.is_published = true
        )
      )
    )
  );

drop policy if exists "Admins can insert questions" on public.questions;
create policy "Admins can insert questions"
  on public.questions for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update questions" on public.questions;
create policy "Admins can update questions"
  on public.questions for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete questions" on public.questions;
create policy "Admins can delete questions"
  on public.questions for delete to authenticated
  using (public.is_admin());

alter table public.question_options enable row level security;
revoke all on table public.question_options from public, anon, authenticated;
grant select on table public.question_options to anon, authenticated;
grant insert, update, delete on table public.question_options to authenticated;
grant all on table public.question_options to service_role;

drop policy if exists "Options of published questions are readable" on public.question_options;
create policy "Options of published questions are readable"
  on public.question_options
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.questions q
      left join public.lessons l on l.id = q.lesson_id
      left join public.courses c on c.id = l.course_id
      where q.id = question_options.question_id
        and q.is_published = true
        and (
          q.lesson_id is null
          or (l.is_published = true and l.section_vocab_test = true and c.is_published = true)
        )
    )
  );

drop policy if exists "Admins can insert question options" on public.question_options;
create policy "Admins can insert question options"
  on public.question_options for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update question options" on public.question_options;
create policy "Admins can update question options"
  on public.question_options for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete question options" on public.question_options;
create policy "Admins can delete question options"
  on public.question_options for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 10. Row Level Security — quizzes & quiz attempts
-- ---------------------------------------------------------------------------

alter table public.quizzes enable row level security;
revoke all on table public.quizzes from public, anon, authenticated;
grant select on table public.quizzes to anon, authenticated;
grant insert, update, delete on table public.quizzes to authenticated;
grant all on table public.quizzes to service_role;

drop policy if exists "Published quizzes are readable" on public.quizzes;
create policy "Published quizzes are readable"
  on public.quizzes
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or (
      is_published = true
      and (
        lesson_id is null
        or exists (
          select 1
          from public.lessons l
          join public.courses c on c.id = l.course_id
          where l.id = quizzes.lesson_id
            and l.is_published = true
            and l.section_quiz = true
            and c.is_published = true
        )
      )
    )
  );

drop policy if exists "Admins can insert quizzes" on public.quizzes;
create policy "Admins can insert quizzes"
  on public.quizzes for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update quizzes" on public.quizzes;
create policy "Admins can update quizzes"
  on public.quizzes for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete quizzes" on public.quizzes;
create policy "Admins can delete quizzes"
  on public.quizzes for delete to authenticated
  using (public.is_admin());

alter table public.quiz_questions enable row level security;
revoke all on table public.quiz_questions from public, anon, authenticated;
grant select on table public.quiz_questions to anon, authenticated;
grant insert, update, delete on table public.quiz_questions to authenticated;
grant all on table public.quiz_questions to service_role;

drop policy if exists "Questions of published quizzes are readable" on public.quiz_questions;
create policy "Questions of published quizzes are readable"
  on public.quiz_questions
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.quizzes z
      where z.id = quiz_questions.quiz_id and z.is_published = true
    )
  );

drop policy if exists "Admins can insert quiz questions" on public.quiz_questions;
create policy "Admins can insert quiz questions"
  on public.quiz_questions for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update quiz questions" on public.quiz_questions;
create policy "Admins can update quiz questions"
  on public.quiz_questions for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete quiz questions" on public.quiz_questions;
create policy "Admins can delete quiz questions"
  on public.quiz_questions for delete to authenticated
  using (public.is_admin());

alter table public.quiz_attempts enable row level security;
revoke all on table public.quiz_attempts from public, anon, authenticated;
grant select, insert on table public.quiz_attempts to authenticated;
grant all on table public.quiz_attempts to service_role;

drop policy if exists "Students read their own quiz attempts" on public.quiz_attempts;
create policy "Students read their own quiz attempts"
  on public.quiz_attempts
  for select
  to authenticated
  using (
    student_id = (select auth.uid())
    and public.is_active_student()
  );

drop policy if exists "Admins can read all quiz attempts" on public.quiz_attempts;
create policy "Admins can read all quiz attempts"
  on public.quiz_attempts
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Students insert their own quiz attempts" on public.quiz_attempts;
create policy "Students insert their own quiz attempts"
  on public.quiz_attempts
  for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and public.is_active_student()
    and exists (
      select 1 from public.quizzes z
      where z.id = quiz_id and z.is_published = true
    )
  );

drop policy if exists "Admins can delete quiz attempts" on public.quiz_attempts;
create policy "Admins can delete quiz attempts"
  on public.quiz_attempts for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 11. Row Level Security — simulations & simulation attempts
-- ---------------------------------------------------------------------------

alter table public.simulations enable row level security;
revoke all on table public.simulations from public, anon, authenticated;
grant select on table public.simulations to anon, authenticated;
grant insert, update, delete on table public.simulations to authenticated;
grant all on table public.simulations to service_role;

drop policy if exists "Published available simulations are readable" on public.simulations;
create policy "Published available simulations are readable"
  on public.simulations
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or (is_published = true and is_available = true)
  );

drop policy if exists "Admins can insert simulations" on public.simulations;
create policy "Admins can insert simulations"
  on public.simulations for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update simulations" on public.simulations;
create policy "Admins can update simulations"
  on public.simulations for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete simulations" on public.simulations;
create policy "Admins can delete simulations"
  on public.simulations for delete to authenticated
  using (public.is_admin());

alter table public.simulation_questions enable row level security;
revoke all on table public.simulation_questions from public, anon, authenticated;
grant select on table public.simulation_questions to anon, authenticated;
grant insert, update, delete on table public.simulation_questions to authenticated;
grant all on table public.simulation_questions to service_role;

drop policy if exists "Questions of published simulations are readable" on public.simulation_questions;
create policy "Questions of published simulations are readable"
  on public.simulation_questions
  for select
  to anon, authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.simulations s
      where s.id = simulation_questions.simulation_id
        and s.is_published = true
        and s.is_available = true
    )
  );

drop policy if exists "Admins can insert simulation questions" on public.simulation_questions;
create policy "Admins can insert simulation questions"
  on public.simulation_questions for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update simulation questions" on public.simulation_questions;
create policy "Admins can update simulation questions"
  on public.simulation_questions for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete simulation questions" on public.simulation_questions;
create policy "Admins can delete simulation questions"
  on public.simulation_questions for delete to authenticated
  using (public.is_admin());

alter table public.simulation_attempts enable row level security;
revoke all on table public.simulation_attempts from public, anon, authenticated;
grant select, insert on table public.simulation_attempts to authenticated;
grant all on table public.simulation_attempts to service_role;

drop policy if exists "Students read their own simulation attempts" on public.simulation_attempts;
create policy "Students read their own simulation attempts"
  on public.simulation_attempts
  for select
  to authenticated
  using (
    student_id = (select auth.uid())
    and public.is_active_student()
  );

drop policy if exists "Admins can read all simulation attempts" on public.simulation_attempts;
create policy "Admins can read all simulation attempts"
  on public.simulation_attempts
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Students insert their own simulation attempts" on public.simulation_attempts;
create policy "Students insert their own simulation attempts"
  on public.simulation_attempts
  for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and public.is_active_student()
    and exists (
      select 1 from public.simulations s
      where s.id = simulation_id and s.is_published = true and s.is_available = true
    )
  );

drop policy if exists "Admins can delete simulation attempts" on public.simulation_attempts;
create policy "Admins can delete simulation attempts"
  on public.simulation_attempts for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 12. Row Level Security — notifications, settings, website content
-- ---------------------------------------------------------------------------

alter table public.admin_notifications enable row level security;
revoke all on table public.admin_notifications from public, anon, authenticated;
grant select, insert, update, delete on table public.admin_notifications to authenticated;
grant all on table public.admin_notifications to service_role;

drop policy if exists "Admins can read notifications" on public.admin_notifications;
create policy "Admins can read notifications"
  on public.admin_notifications for select to authenticated
  using (public.is_admin());

drop policy if exists "Admins can insert notifications" on public.admin_notifications;
create policy "Admins can insert notifications"
  on public.admin_notifications for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update notifications" on public.admin_notifications;
create policy "Admins can update notifications"
  on public.admin_notifications for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete notifications" on public.admin_notifications;
create policy "Admins can delete notifications"
  on public.admin_notifications for delete to authenticated
  using (public.is_admin());

alter table public.academy_settings enable row level security;
revoke all on table public.academy_settings from public, anon, authenticated;
grant select on table public.academy_settings to anon, authenticated;
grant insert, update, delete on table public.academy_settings to authenticated;
grant all on table public.academy_settings to service_role;

drop policy if exists "Academy settings are readable" on public.academy_settings;
create policy "Academy settings are readable"
  on public.academy_settings for select to anon, authenticated
  using (true);

drop policy if exists "Admins can insert academy settings" on public.academy_settings;
create policy "Admins can insert academy settings"
  on public.academy_settings for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update academy settings" on public.academy_settings;
create policy "Admins can update academy settings"
  on public.academy_settings for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete academy settings" on public.academy_settings;
create policy "Admins can delete academy settings"
  on public.academy_settings for delete to authenticated
  using (public.is_admin());

alter table public.site_content enable row level security;
revoke all on table public.site_content from public, anon, authenticated;
grant select on table public.site_content to anon, authenticated;
grant insert, update, delete on table public.site_content to authenticated;
grant all on table public.site_content to service_role;

drop policy if exists "Website content is readable" on public.site_content;
create policy "Website content is readable"
  on public.site_content for select to anon, authenticated
  using (true);

drop policy if exists "Admins can insert website content" on public.site_content;
create policy "Admins can insert website content"
  on public.site_content for insert to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update website content" on public.site_content;
create policy "Admins can update website content"
  on public.site_content for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete website content" on public.site_content;
create policy "Admins can delete website content"
  on public.site_content for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 13. Storage: the private `academy-videos` bucket and its admin-only policy
--     already cover `course-thumbnails/`, `question-images/` and lesson media.
--     No anonymous/student object policies are created.
-- ---------------------------------------------------------------------------
