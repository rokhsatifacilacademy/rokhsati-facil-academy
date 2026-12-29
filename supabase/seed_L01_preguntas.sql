-- Rokhsati Fácil Academy — L01 Questions Seed ("Definiciones y tipos de vehículos")
-- Source: L01_Preguntas.xlsx — all rows parsed, UTF-8 preserved
-- Idempotent: ON CONFLICT DO UPDATE, safe to re-run in Supabase SQL Editor

-- =============================================================================
-- 0. Add `code` column to public.lessons (idempotent)
--    Follows the same additive pattern used for units.code.
-- =============================================================================

alter table public.lessons
  add column if not exists code text;

create index if not exists lessons_code_idx
  on public.lessons (code)
  where code is not null;

comment on column public.lessons.code is
  'Admin-set lesson code (e.g. L01, L02) used to reference lessons in seed data.';

-- Set code = 'L01' on the matching lesson (do not hardcode UUID).
-- Matches by title from the Excel source: "L01 - Definiciones y tipos de vehículos".
update public.lessons
set code = 'L01'
where id = (
  select id from public.lessons
  where title ilike '%Definiciones y tipos de vehículos%'
  limit 1
);

-- =============================================================================
-- 1. Ensure public.questions and public.question_options exist (idempotent)
-- =============================================================================

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid references public.lessons (id) on delete set null,
  video_id uuid references public.videos (id) on delete set null,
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
  position integer not null default 0 check (position >= 0),
  correction_video_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists questions_lesson_idx on public.questions (lesson_id);
create index if not exists questions_category_idx on public.questions (category, difficulty);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'questions_lesson_position_key'
      and conrelid = 'public.questions'::regclass
  ) then
    alter table public.questions
      add constraint questions_lesson_position_key unique (lesson_id, position);
  end if;
end $$;

drop trigger if exists set_questions_updated_at on public.questions;
create trigger set_questions_updated_at
  before update on public.questions
  for each row execute function public.set_content_updated_at();

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 500),
  is_correct boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.question_options
  add column if not exists created_at timestamptz not null default now();
alter table public.question_options
  add column if not exists updated_at timestamptz not null default now();

create index if not exists question_options_question_idx
  on public.question_options (question_id, sort_order);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'question_options_question_sort_order_key'
      and conrelid = 'public.question_options'::regclass
  ) then
    alter table public.question_options
      add constraint question_options_question_sort_order_key unique (question_id, sort_order);
  end if;
end $$;

drop trigger if exists set_question_options_updated_at on public.question_options;
create trigger set_question_options_updated_at
  before update on public.question_options
  for each row execute function public.set_content_updated_at();

-- =============================================================================
-- 2. Row Level Security + grants
-- =============================================================================

-- --- questions ---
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

-- --- question_options ---
alter table public.question_options enable row level security;
revoke all on table public.question_options from public, anon, authenticated;
grant select (id, question_id, text, sort_order) on table public.question_options to authenticated;
grant insert, update, delete on table public.question_options to authenticated;
grant all on table public.question_options to service_role;

-- `is_correct` is intentionally NOT granted to `authenticated`/`anon` so
-- students cannot retrieve correct answers before submitting.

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

-- =============================================================================
-- 3. INSERT questions for L01 (idempotent via ON CONFLICT (lesson_id, position))
--    Lesson is looked up dynamically: (select id from public.lessons where code = 'L01' limit 1)
-- =============================================================================

-- Question 1: L01-001 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Quién tiene la consideración de conductor de un vehículo?',
  '',
  'Se considera conductor a quien maneja el mecanismo de dirección o va al mando de un vehículo. La definición legal también contempla determinados supuestos relacionados con animales.',
  'Definición / Conductor',
  'easy',
  NULL,
  true,
  1,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 1 (L01-001)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 1
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'La persona que viaja como pasajero.', false, 1 from q union all
select q.id, 'La persona que maneja o va al mando de un vehículo.', true, 2 from q union all
select q.id, 'Cualquier persona que se encuentre cerca del vehículo.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 2: L01-002 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Una persona que lleva una bicicleta caminando por la vía, ¿qué consideración tiene?',
  '',
  'Quien conduce un ciclo a pie tiene la consideración de peatón.',
  'Definición / Peatón',
  'easy',
  NULL,
  true,
  2,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 2 (L01-002)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 2
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Conductor.', false, 1 from q union all
select q.id, 'Peatón.', true, 2 from q union all
select q.id, 'Pasajero.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 3: L01-003 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Una persona se desplaza en una silla de ruedas eléctrica. ¿Tiene consideración de peatón?',
  '',
  'Las personas que se desplazan en silla de ruedas, con o sin motor, tienen consideración de peatones conforme a la normativa aplicable.',
  'Definición / Peatón / Movilidad reducida',
  'easy',
  NULL,
  true,
  3,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 3 (L01-003)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 3
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', true, 1 from q union all
select q.id, 'No, porque tiene motor.', false, 2 from q union all
select q.id, 'Solo si circula por la acera.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 4: L01-004 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué consideración tiene quien lleva caminando un ciclomotor de dos ruedas?',
  '',
  'La normativa contempla como peatón a quien lleva a pie un ciclomotor de dos ruedas.',
  'Definición / Peatón',
  'medium',
  NULL,
  true,
  4,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 4 (L01-004)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 4
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Conductor.', false, 1 from q union all
select q.id, 'Peatón.', true, 2 from q union all
select q.id, 'Pasajero.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 5: L01-005 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Una persona lleva una motocicleta caminando. ¿Qué consideración tiene a efectos de circulación?',
  '',
  'La consideración de peatón para quien lleva un vehículo a pie no se extiende de forma general a una motocicleta. Debe distinguirse de los supuestos específicos de ciclos y ciclomotores de dos ruedas.',
  'Definición / Conductor / Peatón',
  'medium',
  NULL,
  true,
  5,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 5 (L01-005)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 5
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Peatón.', false, 1 from q union all
select q.id, 'Conductor.', true, 2 from q union all
select q.id, 'Ciclista.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 6: L01-006 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Cuál es la definición general de vehículo en el contexto de la circulación?',
  '',
  'La definición de vehículo es más amplia que la de automóvil y no se limita a los vehículos con motor. Debe aplicarse la definición legal vigente.',
  'Definición / Vehículo',
  'easy',
  NULL,
  true,
  6,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 6 (L01-006)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 6
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Exclusivamente un automóvil con motor.', false, 1 from q union all
select q.id, 'Un aparato apto para circular por las vías o terrenos comprendidos en la normativa.', true, 2 from q union all
select q.id, 'Únicamente un vehículo destinado al transporte de personas.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 7: L01-007 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Cuál de las siguientes opciones contiene únicamente ejemplos de vehículos sin motor tratados en el tema?',
  '',
  'La bicicleta, el vehículo de tracción animal y el remolque son ejemplos de vehículos sin motor dentro de la clasificación didáctica del tema.',
  'Calificación / Vehículos sin motor',
  'medium',
  NULL,
  true,
  7,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 7 (L01-007)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 7
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Bicicleta, vehículo de tracción animal y remolque.', true, 1 from q union all
select q.id, 'Motocicleta, camión y bicicleta.', false, 2 from q union all
select q.id, 'Autobús, tranvía y motocicleta.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 8: L01-008 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿La presencia de un motor implica siempre que un vehículo se clasifique como vehículo de motor en el sentido legal?',
  '',
  'La clasificación legal no depende únicamente de que exista físicamente un motor. Algunas categorías, como el tranvía, tienen un tratamiento específico. Cada caso debe comprobarse conforme a la definición legal aplicable.',
  'Calificación / Vehículos de motor y categorías especiales',
  'medium',
  NULL,
  true,
  8,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 8 (L01-008)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 8
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí, sin excepciones.', false, 1 from q union all
select q.id, 'No; algunas categorías tienen un tratamiento o una exclusión específica en la normativa.', true, 2 from q union all
select q.id, 'Solo depende del número de ruedas.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 9: L01-009 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Cuál de los siguientes vehículos puede estar incluido en la categoría de automóvil?',
  '',
  'La categoría automóvil no se limita a los turismos; incluye, entre otros, determinados vehículos como las motocicletas.',
  'Calificación / Automóviles',
  'medium',
  NULL,
  true,
  9,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 9 (L01-009)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 9
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Una motocicleta.', true, 1 from q union all
select q.id, 'Un remolque sin propulsión propia.', false, 2 from q union all
select q.id, 'Una bicicleta convencional.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 10: L01-010 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué relación existe entre automóvil y turismo?',
  '',
  'Automóvil es una categoría más amplia. El turismo es uno de los tipos incluidos en ella.',
  'Calificación / Automóviles / Turismo',
  'easy',
  NULL,
  true,
  10,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 10 (L01-010)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 10
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Son términos equivalentes en todos los casos.', false, 1 from q union all
select q.id, 'El turismo es un tipo concreto de automóvil.', true, 2 from q union all
select q.id, 'Todo automóvil es necesariamente un turismo.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 11: L01-011 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué característica identifica al derivado de turismo descrito en el tema?',
  '',
  'El derivado de turismo parte de un turismo y presenta una configuración adaptada, normalmente con una sola fila de asientos y espacio posterior destinado a carga o servicio. La definición técnica debe contrastarse con la normativa de clasificación.',
  'Calificación / Automóviles / Derivado de turismo',
  'medium',
  NULL,
  true,
  11,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 11 (L01-011)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 11
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Dispone de una sola fila de asientos y una zona posterior adaptada para la carga o el servicio.', true, 1 from q union all
select q.id, 'Está diseñado exclusivamente para transportar viajeros de pie.', false, 2 from q union all
select q.id, 'Carece de carrocería.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 12: L01-012 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué permite transportar un vehículo mixto adaptable?',
  '',
  'El vehículo mixto adaptable está concebido para transportar personas y mercancías, pudiendo adaptar su espacio conforme a sus características y homologación.',
  'Calificación / Automóviles / Mixto adaptable',
  'easy',
  NULL,
  true,
  12,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 12 (L01-012)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 12
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Únicamente mercancías.', false, 1 from q union all
select q.id, 'Únicamente personas.', false, 2 from q union all
select q.id, 'Personas y mercancías, simultáneamente o de forma alternativa, según su configuración y homologación.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 13: L01-013 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué diferencia constructiva destaca el tema entre un camión y una furgoneta?',
  '',
  'La explicación del tema utiliza la separación de la cabina y la zona de carga como distinción visual básica entre un camión rígido y una furgoneta. La clasificación técnica puede depender de la construcción y homologación.',
  'Calificación / Automóviles / Camión y furgoneta',
  'medium',
  NULL,
  true,
  13,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 13 (L01-013)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 13
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'En el camión, la cabina está diferenciada de la zona de carga; en la furgoneta, ambas se integran en la misma carrocería.', true, 1 from q union all
select q.id, 'La furgoneta no puede transportar mercancías.', false, 2 from q union all
select q.id, 'El camión no dispone de motor.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 14: L01-014 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué caracteriza a un autobús articulado?',
  '',
  'Un autobús articulado está compuesto por secciones unidas mediante una articulación que permite el movimiento relativo entre ellas.',
  'Calificación / Automóviles / Autobús',
  'easy',
  NULL,
  true,
  14,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 14 (L01-014)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 14
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Está formado por secciones unidas mediante una articulación.', true, 1 from q union all
select q.id, 'Es cualquier autobús que arrastra un remolque independiente.', false, 2 from q union all
select q.id, 'Es un autobús que solo puede circular por autopistas.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 15: L01-015 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es un sidecar en una motocicleta?',
  '',
  'El sidecar es una estructura lateral acoplada a una motocicleta. La configuración y plazas autorizadas dependen de la homologación.',
  'Calificación / Automóviles / Motocicletas',
  'easy',
  NULL,
  true,
  15,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 15 (L01-015)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 15
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un compartimento lateral unido a la motocicleta, destinado al transporte de otra persona o carga según su homologación.', true, 1 from q union all
select q.id, 'Un remolque agrícola.', false, 2 from q union all
select q.id, 'Un tipo de casco.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 16: L01-016 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué caracteriza a un vehículo especial?',
  '',
  'Los vehículos especiales están destinados a realizar funciones o trabajos específicos, como actividades agrícolas, obras o servicios, de acuerdo con su definición y clasificación legal.',
  'Calificación / Vehículos especiales',
  'easy',
  NULL,
  true,
  16,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 16 (L01-016)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 16
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Está destinado a realizar trabajos o servicios específicos, o presenta características constructivas especiales previstas en la normativa.', true, 1 from q union all
select q.id, 'Es cualquier turismo de color llamativo.', false, 2 from q union all
select q.id, 'Es un vehículo que solo puede transportar pasajeros.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 17: L01-017 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Cuál es la diferencia entre un vehículo especial autopropulsado y uno remolcado?',
  '',
  'El vehículo autopropulsado se desplaza mediante su propio sistema de propulsión. El remolcado necesita otro vehículo que lo arrastre.',
  'Calificación / Vehículos especiales / Autopropulsados y remolcados',
  'medium',
  NULL,
  true,
  17,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 17 (L01-017)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 17
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'El autopropulsado dispone de propulsión propia; el remolcado necesita ser arrastrado por otro vehículo.', true, 1 from q union all
select q.id, 'El autopropulsado no tiene ruedas.', false, 2 from q union all
select q.id, 'El remolcado siempre transporta pasajeros.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 18: L01-018 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Puede existir un vehículo especial agrícola remolcado?',
  '',
  'Los vehículos especiales pueden ser autopropulsados o remolcados. La ausencia de motor propio no impide que un vehículo pertenezca a una categoría especial remolcada.',
  'Calificación / Vehículos especiales / Remolcados',
  'medium',
  NULL,
  true,
  18,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 18 (L01-018)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 18
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No, todos los vehículos especiales deben tener motor propio.', false, 1 from q union all
select q.id, 'Sí, puede ser un vehículo especial remolcado.', true, 2 from q union all
select q.id, 'Solo si transporta personas.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 19: L01-019 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es un ciclo?',
  '',
  'La definición de ciclo se basa en el número mínimo de ruedas y en la propulsión mediante el esfuerzo muscular de sus ocupantes, con las particularidades previstas para los ciclos de pedaleo asistido.',
  'Calificación / Vehículos sin motor / Ciclos',
  'medium',
  NULL,
  true,
  19,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 19 (L01-019)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 19
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un vehículo de dos ruedas como mínimo, accionado principalmente por el esfuerzo muscular de sus ocupantes, mediante pedales o manivelas.', true, 1 from q union all
select q.id, 'Cualquier vehículo con motor de combustión.', false, 2 from q union all
select q.id, 'Un vehículo destinado exclusivamente al transporte de mercancías.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 20: L01-020 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es un vehículo de tracción animal?',
  '',
  'Es un vehículo cuyo desplazamiento se produce mediante la fuerza de uno o varios animales que lo arrastran.',
  'Calificación / Vehículos sin motor / Tracción animal',
  'easy',
  NULL,
  true,
  20,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 20 (L01-020)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 20
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un vehículo arrastrado por uno o varios animales.', true, 1 from q union all
select q.id, 'Un vehículo impulsado por un motor eléctrico.', false, 2 from q union all
select q.id, 'Un vehículo accionado por pedales.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 21: L01-021 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Cuál es la velocidad máxima por construcción que caracteriza, con carácter general, a un ciclomotor?',
  '',
  'La velocidad máxima por construcción de los ciclomotores no debe superar los 45 km/h, junto con los demás requisitos técnicos de su categoría.',
  'Calificación / Ciclomotor',
  'easy',
  NULL,
  true,
  21,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 21 (L01-021)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 21
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, '45 km/h.', true, 1 from q union all
select q.id, '60 km/h.', false, 2 from q union all
select q.id, '90 km/h.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 22: L01-022 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿A qué categoría europea pertenece el cuadriciclo ligero?',
  '',
  'El cuadriciclo ligero pertenece a la categoría europea L6e. Sus límites técnicos y requisitos deben comprobarse en la normativa de homologación aplicable.',
  'Calificación / Ciclomotor / Cuadriciclo ligero',
  'medium',
  NULL,
  true,
  22,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 22 (L01-022)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 22
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'L6e.', true, 1 from q union all
select q.id, 'L3e.', false, 2 from q union all
select q.id, 'M1.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 23: L01-023 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Cómo se trata al tranvía en la clasificación legal general explicada en el tema?',
  '',
  'El tranvía dispone de motor, pero tiene un tratamiento específico y queda excluido de la definición general de vehículo de motor en la clasificación legal correspondiente.',
  'Calificación / Tranvía',
  'medium',
  NULL,
  true,
  23,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 23 (L01-023)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 23
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Como automóvil.', false, 1 from q union all
select q.id, 'Como vehículo de motor en todos los casos.', false, 2 from q union all
select q.id, 'Como una categoría excluida de la definición general de vehículo de motor.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 24: L01-024 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué significan las siglas VMP?',
  '',
  'VMP significa Vehículo de Movilidad Personal. La categoría incluye determinados vehículos de una plaza, propulsados exclusivamente por motores eléctricos, que cumplen los requisitos reglamentarios.',
  'Calificación / VMP',
  'easy',
  NULL,
  true,
  24,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 24 (L01-024)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 24
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Vehículo de Movilidad Personal.', true, 1 from q union all
select q.id, 'Vehículo Motorizado Profesional.', false, 2 from q union all
select q.id, 'Vehículo de Motor Público.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 25: L01-025 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué diferencia existe entre un VMP y un vehículo para personas de movilidad reducida?',
  '',
  'Los VMP y los vehículos para personas de movilidad reducida son categorías diferentes y no deben confundirse por el hecho de que algunos dispongan de motor eléctrico.',
  'Calificación / VMP / Movilidad reducida',
  'medium',
  NULL,
  true,
  25,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 25 (L01-025)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 25
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Son exactamente la misma categoría.', false, 1 from q union all
select q.id, 'Son categorías diferentes, con definiciones y condiciones propias.', true, 2 from q union all
select q.id, 'Ambos deben tener siempre cuatro ruedas.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 26: L01-WEB-001 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Según la definición del Reglamento General de Vehículos, ¿un vehículo construido específicamente para personas con movilidad reducida es un vehículo a motor?',
  '',
  'La categoría está expresamente excluida de la definición general de vehículo a motor. La clasificación de tráfico no determina por sí sola otras obligaciones, como el seguro.',
  'Definiciones básicas / Vehículo para movilidad reducida',
  'easy',
  NULL,
  true,
  26,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 26 (L01-WEB-001)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 26
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí, necesariamente, por disponer de motor.', false, 1 from q union all
select q.id, 'No; esa categoría está expresamente excluida de esa definición.', true, 2 from q union all
select q.id, 'Solo si pesa menos de 200 kg.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 27: L01-WEB-002 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué finalidad caracteriza a los vehículos especiales y, dentro de ellos, a una máquina automotriz de obras o servicios?',
  '',
  'Los vehículos especiales pueden ser autopropulsados o remolcados y están concebidos para obras o servicios. La máquina automotriz dispone de propulsión propia.',
  'Calificación de los vehículos / Vehículos especiales / máquina automotriz',
  'medium',
  NULL,
  true,
  27,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 27 (L01-WEB-002)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 27
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Transportar viajeros en líneas regulares; la máquina automotriz carece de motor propio.', false, 1 from q union all
select q.id, 'Transportar mercancías por carretera; la máquina automotriz debe ser remolcada.', false, 2 from q union all
select q.id, 'Realizar trabajos o servicios determinados; la máquina automotriz dispone de propulsión propia.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 28: L01-WEB-003 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué automóvil se concibe para transportar personas y sus equipajes con más de nueve plazas, incluida la del conductor?',
  '',
  'La definición de autobús o autocar comprende más de nueve plazas incluido el conductor. El turismo tiene como máximo nueve plazas en total.',
  'Calificación de los vehículos / Autobús / Autocar',
  'easy',
  NULL,
  true,
  28,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 28 (L01-WEB-003)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 28
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un turismo, cualquiera que sea su número de plazas.', false, 1 from q union all
select q.id, 'Un derivado de turismo con una sola fila.', false, 2 from q union all
select q.id, 'Un autobús o autocar.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 29: L01-WEB-004 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Son conjuntos de vehículos el tren de carretera y el vehículo articulado, y qué los diferencia?',
  '',
  'Ambos son conjuntos. El tren de carretera combina vehículo de motor y remolque; el vehículo articulado combina vehículo de motor y semirremolque.',
  'Calificación de los vehículos / Tren de carretera / Vehículo articulado',
  'medium',
  NULL,
  true,
  29,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 29 (L01-WEB-004)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 29
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí, ambos son conjuntos: el tren une un vehículo de motor con un remolque; el articulado lo une con un semirremolque.', true, 1 from q union all
select q.id, 'El tren solo puede llevar personas y el articulado solo mercancías.', false, 2 from q union all
select q.id, 'Ambos necesitan siempre más de doce metros de longitud.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 30: L01-WEB-005 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Para qué se construye principalmente un tractor agrícola?',
  '',
  'Es un vehículo especial autopropulsado destinado a arrastrar, empujar, llevar o accionar aperos, maquinaria o remolques agrícolas.',
  'Calificación de los vehículos / Vehículos especiales agrícolas / Tractor',
  'easy',
  NULL,
  true,
  30,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 30 (L01-WEB-005)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 30
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Para transportar viajeros en rutas urbanas.', false, 1 from q union all
select q.id, 'Para arrastrar, empujar, llevar o accionar aperos, maquinaria o remolques agrícolas.', true, 2 from q union all
select q.id, 'Para circular exclusivamente sobre raíles.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 31: L01-WEB-006 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Según su definición, ¿qué vehículos pueden arrastrar un remolque agrícola?',
  '',
  'La definición de remolque agrícola enumera esas clases y comprende también semirremolques agrícolas. Deben respetarse las condiciones técnicas del conjunto.',
  'Calificación de los vehículos / Vehículos especiales agrícolas / Remolque agrícola',
  'medium',
  NULL,
  true,
  31,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 31 (L01-WEB-006)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 31
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Solo un turismo de hasta 3.500 kg.', false, 1 from q union all
select q.id, 'Cualquier automóvil, sin comprobar su homologación.', false, 2 from q union all
select q.id, 'Un tractor agrícola, motocultor, portador o máquina agrícola automotriz, cumpliendo las condiciones técnicas aplicables.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 32: L01-WEB-007 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué caracteriza a una máquina remolcada de obras o servicios y cómo se traslada si no tiene propulsión propia para desplazarse?',
  '',
  'Es un vehículo especial concebido para trabajos de obras o servicios que, para trasladarse y maniobrar, debe ser arrastrado o empujado por un tractor o máquina automotriz.',
  'Calificación de los vehículos / Vehículos especiales / Máquina remolcada',
  'medium',
  NULL,
  true,
  32,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 32 (L01-WEB-007)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 32
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Vehículo especial para obras o servicios; se traslada arrastrado o empujado por un tractor o una máquina automotriz.', true, 1 from q union all
select q.id, 'Vehículo especial para obras o servicios; se traslada siempre por su propio motor de tracción.', false, 2 from q union all
select q.id, 'Vehículo de transporte de mercancías; se traslada enganchado a cualquier turismo.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 33: L01-WEB-008 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué característica define a un tranvía?',
  '',
  'El tranvía circula sobre raíles instalados en la vía. Tiene un tratamiento legal específico en la definición general de vehículo a motor.',
  'Calificación de los vehículos / Tranvía',
  'easy',
  NULL,
  true,
  33,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 33 (L01-WEB-008)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 33
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Circular por neumáticos sin conexión con la vía.', false, 1 from q union all
select q.id, 'Marchar por raíles instalados en la vía.', true, 2 from q union all
select q.id, 'Ser cualquier autobús eléctrico con más de nueve plazas.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 34: L01-WEB-009 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Puede transportar a otra persona en un VMP ordinario, como un patinete eléctrico, diseñado para una plaza?',
  '',
  'Un VMP ordinario es de una sola plaza. Circular despacio no autoriza a transportar un pasajero adicional.',
  'Calificación de los vehículos / VMP / plazas',
  'easy',
  NULL,
  true,
  34,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 34 (L01-WEB-009)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 34
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No; es de una sola plaza y su propulsión es exclusivamente eléctrica.', true, 1 from q union all
select q.id, 'Sí, si las dos personas pesan poco.', false, 2 from q union all
select q.id, 'Sí, si se circula a menos de 10 km/h.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 35: L01-WEB-010 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Además de quien va al mando de un vehículo, ¿quién tiene la consideración de conductor en las definiciones de tráfico?',
  '',
  'La definición incluye a quien tiene a su cargo animales. Llevar a pie un ciclo o ciclomotor de dos ruedas es uno de los supuestos considerados peatón.',
  'Definiciones básicas / Conductor / Animales',
  'medium',
  NULL,
  true,
  35,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 35 (L01-WEB-010)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 35
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Cualquier pasajero que conozca el camino.', false, 1 from q union all
select q.id, 'La persona a cuyo cargo están los animales que conduce, en los términos legales.', true, 2 from q union all
select q.id, 'Quien lleva a pie una bicicleta, en todos los casos.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 36: L01-WEB-011 | difficulty='Difícil' -> hard
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'En la subcategoría europea L7e-A, quad pesado para carretera, ¿qué potencia nominal continua o neta máxima establece el criterio de clasificación?',
  '',
  'Para la subcategoría L7e-A, el criterio indicado establece una potencia máxima no superior a 15 kW, además de los demás requisitos de esa subcategoría.',
  'Calificación de los vehículos / Quad / Categoría L7e-A',
  'hard',
  NULL,
  true,
  36,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 36 (L01-WEB-011)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 36
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No superior a 15 kW.', true, 1 from q union all
select q.id, 'No superior a 75 kW.', false, 2 from q union all
select q.id, 'No superior a 35 kW.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 37: L01-WEB-012 | difficulty='Difícil' -> hard
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'A efectos de circulación, ¿cómo se considera a una persona con movilidad reducida que se desplaza en un VMP al paso de persona?',
  '',
  'La consideración de peatón se aplica al supuesto específico previsto legalmente; no significa que cualquier usuario de VMP que circule despacio sea peatón.',
  'Definiciones básicas / Peatón / VMP y movilidad reducida',
  'hard',
  NULL,
  true,
  37,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 37 (L01-WEB-012)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 37
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Siempre como conductor de automóvil, por llevar motor eléctrico.', false, 1 from q union all
select q.id, 'Como peatón, en el supuesto específico descrito.', true, 2 from q union all
select q.id, 'Como ciclista profesional, con independencia de su movilidad.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 38: L01-WEB-013 | difficulty='Difícil' -> hard
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Un ciclo diseñado para funcionar a pedal tiene propulsión eléctrica auxiliar de 500 W destinada a ayudar al pedaleo, que se interrumpe a 25 km/h. ¿En qué subcategoría europea se encuadra?',
  '',
  'Los datos descritos corresponden a un ciclo de motor L1e-A. La bicicleta de pedaleo asistido de hasta 250 W es una definición distinta.',
  'Calificación de los vehículos / Ciclo de motor / Pedaleo asistido',
  'hard',
  NULL,
  true,
  38,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 38 (L01-WEB-013)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 38
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'En la de bicicleta de pedales con pedaleo asistido exenta de homologación por no superar 250 W.', false, 1 from q union all
select q.id, 'En L1e-A, ciclo de motor.', true, 2 from q union all
select q.id, 'En L3e, motocicleta, por superar siempre los 45 km/h.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 39: L01-WEB-014 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Un trolebús, ¿se considera un vehículo de motor?',
  '',
  'El trolebús se incluye en la definición de autobús o autocar y, como automóvil, es vehículo de motor. No circula por raíles como el tranvía.',
  'Calificación de los vehículos / Trolebús',
  'medium',
  NULL,
  true,
  39,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 39 (L01-WEB-014)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 39
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', true, 1 from q union all
select q.id, 'No; se equipara a un tranvía que circula sobre raíles.', false, 2 from q union all
select q.id, 'Solo si dispone además de un motor de combustión.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 40: L01-WEB-015 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Quién se considera titular de un vehículo?',
  '',
  'Es titular la persona a cuyo nombre está inscrito el vehículo en el registro oficial. Puede coincidir o no con el propietario o tomador del seguro.',
  'Definiciones básicas / Titular del vehículo',
  'easy',
  NULL,
  true,
  40,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 40 (L01-WEB-015)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 40
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Aquella persona que es la propietaria de dicho vehículo.', false, 1 from q union all
select q.id, 'Aquella persona a cuyo nombre figura inscrito el vehículo en el registro correspondiente.', true, 2 from q union all
select q.id, 'Aquella persona que tiene el seguro a su nombre.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 41: L01-WEB-016 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Conforme a las definiciones recogidas en el Reglamento General de Vehículos, un remolque o semirremolque concebido y acondicionado para ser utilizado como vivienda móvil, permitiéndose el uso de su habitáculo cuando el vehículo se encuentra estacionado, es...',
  '',
  'Una caravana es un remolque o semirremolque acondicionado como vivienda móvil. La autocaravana es un vehículo autopropulsado.',
  'Calificación de los vehículos / Caravana',
  'medium',
  NULL,
  true,
  41,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 41 (L01-WEB-016)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 41
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un vehículo acondicionado para mercancías a temperatura dirigida.', false, 1 from q union all
select q.id, 'Una caravana.', true, 2 from q union all
select q.id, 'Una autocaravana.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 42: L01-WEB-017 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Según la definición general de la Ley de Tráfico, ¿un ciclomotor es un vehículo de motor?',
  '',
  'A efectos de la definición general de la Ley de Tráfico, el ciclomotor está expresamente excluido de la definición de vehículo de motor, aunque disponga de motor.',
  'Calificación de los vehículos / Vehículos de motor / Ciclomotor',
  'medium',
  NULL,
  true,
  42,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 42 (L01-WEB-017)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 42
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí, porque es un vehículo autopropulsado.', false, 1 from q union all
select q.id, 'Sí, porque tiene motor.', false, 2 from q union all
select q.id, 'No.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 43: L01-WEB-018 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'En las definiciones de tráfico, ¿qué describe correctamente un automóvil?',
  '',
  'Automóvil es una categoría de vehículo de motor destinada normalmente al transporte de personas o cosas o a la tracción de otros vehículos con ese fin. Se excluyen los vehículos especiales.',
  'Calificación de los vehículos / Automóvil',
  'medium',
  NULL,
  true,
  43,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 43 (L01-WEB-018)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 43
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un vehículo de motor que sirve normalmente al transporte de personas o cosas, o a la tracción con ese fin, excluidos los vehículos especiales.', true, 1 from q union all
select q.id, 'Cualquier vehículo que tenga siempre cuatro ruedas, incluidos todos los especiales.', false, 2 from q union all
select q.id, 'Un vehículo que no puede transportar mercancías.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 44: L01-WEB-019 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Un tren de carretera se considera un vehículo de motor?',
  '',
  'Un tren de carretera es un automóvil constituido por un vehículo de motor enganchado a un remolque y se considera vehículo de motor.',
  'Calificación de los vehículos / Tren de carretera',
  'medium',
  NULL,
  true,
  44,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 44 (L01-WEB-019)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 44
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No, se considera un vehículo especial.', false, 1 from q union all
select q.id, 'No.', false, 2 from q union all
select q.id, 'Sí.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 45: L01-WEB-020 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Al ir montado en un ciclo o ciclomotor de dos ruedas y al llevarlo a pie, ¿qué consideración tiene la persona en cada caso?',
  '',
  'Quien circula montado va al mando y se considera conductor. Quien lleva a pie un ciclo o ciclomotor de dos ruedas tiene consideración de peatón.',
  'Definiciones básicas / Conductor y peatón / Ciclo y ciclomotor',
  'medium',
  NULL,
  true,
  45,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 45 (L01-WEB-020)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 45
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Peatón en ambos casos.', false, 1 from q union all
select q.id, 'Conductor al ir montado y peatón al llevarlo a pie.', true, 2 from q union all
select q.id, 'Conductor en ambos casos.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 46: L01-WEB-021 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Tienen la consideración de vehículos de movilidad personal (VMP) los vehículos para personas con movilidad reducida?',
  '',
  'Los vehículos para personas con movilidad reducida están excluidos de la definición de VMP y tienen categoría propia.',
  'Calificación de los vehículos / VMP / Movilidad reducida',
  'medium',
  NULL,
  true,
  46,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 46 (L01-WEB-021)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 46
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí, pero solo en zonas urbanas.', false, 1 from q union all
select q.id, 'No, están excluidos de esa categoría.', true, 2 from q union all
select q.id, 'Sí, son VMP.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 47: L01-WEB-022 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'En un vehículo de autoescuela realizando clases prácticas, ¿quién es considerado el conductor?',
  '',
  'En un vehículo de aprendizaje se considera conductor a la persona responsable de los mandos adicionales, conforme a la definición aplicable.',
  'Definiciones básicas / Conductor / Vehículo de autoescuela',
  'medium',
  NULL,
  true,
  47,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 47 (L01-WEB-022)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 47
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Tanto el alumno como el profesor, ya que comparten los mandos.', false, 1 from q union all
select q.id, 'El alumno, ya que es quien maneja el volante y los pedales.', false, 2 from q union all
select q.id, 'El profesor, por ser responsable de los mandos adicionales.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 48: L01-WEB-023 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es un vehículo?',
  '',
  'La definición legal comprende aparatos aptos para circular por las vías y terrenos incluidos en la legislación. Abarca categorías con motor y sin motor y no exige estar circulando en ese instante.',
  'Definiciones básicas / Vehículo',
  'easy',
  NULL,
  true,
  48,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 48 (L01-WEB-023)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 48
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Únicamente un automóvil de pasajeros que disponga de motor.', false, 1 from q union all
select q.id, 'Un aparato apto para circular por las vías y terrenos comprendidos en la legislación de tráfico, con o sin motor y aunque no esté circulando en ese momento.', true, 2 from q union all
select q.id, 'Únicamente un aparato que se encuentre circulando en una vía pública en ese instante.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 49: L01-WEB-024 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es la masa en carga?',
  '',
  'La masa en carga es la masa efectiva del vehículo y de lo que transporta en ese momento, incluida la masa del personal de servicio y de los pasajeros.',
  'Calificación de los vehículos / Masa en carga',
  'medium',
  NULL,
  true,
  49,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 49 (L01-WEB-024)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 49
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'La masa efectiva del vehículo y de su carga sin incluir la masa de los pasajeros.', false, 1 from q union all
select q.id, 'La masa efectiva del vehículo y de su carga incluida la masa de los pasajeros.', true, 2 from q union all
select q.id, 'La masa efectiva del vehículo únicamente, sin contar la carga.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 50: L01-WEB-025 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿La persona que empuja o arrastra un coche de niño es considerada peatón?',
  '',
  'La definición de peatón incluye a quien empuja o arrastra un coche de niño o de una persona con discapacidad, o cualquier otro vehículo sin motor de pequeñas dimensiones.',
  'Definiciones básicas / Peatón / Coche infantil',
  'easy',
  NULL,
  true,
  50,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 50 (L01-WEB-025)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 50
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', true, 1 from q union all
select q.id, 'No, se considera conductor de un vehículo sin motor.', false, 2 from q union all
select q.id, 'No.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 51: L01-WEB-026 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Según el Reglamento General de Vehículos, un ciclo es un vehículo...',
  '',
  'La definición se refiere al esfuerzo muscular de quienes lo ocupan, normalmente mediante pedales o manivelas. La normativa contempla ciclos de pedaleo asistido bajo límites concretos.',
  'Calificación de los vehículos / Ciclo',
  'medium',
  NULL,
  true,
  51,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 51 (L01-WEB-026)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 51
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'De una sola rueda movido necesariamente por motor.', false, 1 from q union all
select q.id, 'De cualquier número de ruedas cuya única propulsión es un motor de combustión.', false, 2 from q union all
select q.id, 'De dos ruedas por lo menos, accionado por el esfuerzo muscular de sus ocupantes, en particular mediante pedales o manivelas.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 52: L01-WEB-027 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué característica define a un semirremolque?',
  '',
  'El semirremolque no es autopropulsado. Parte de él se apoya en el vehículo tractor y le transmite una parte sustancial de su masa.',
  'Calificación de los vehículos / Semirremolque',
  'medium',
  NULL,
  true,
  52,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 52 (L01-WEB-027)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 52
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Se acopla a un automóvil, sobre el que reposa parte de él y al que transmite una parte sustancial de su masa.', true, 1 from q union all
select q.id, 'Dispone de un motor que le permite circular sin vehículo tractor.', false, 2 from q union all
select q.id, 'Se diseña para que toda su masa repose siempre en sus propios ejes, sin transmitir una parte sustancial al automóvil.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 53: L01-WEB-028 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Se considera peatón a la persona...',
  '',
  'Es peatón quien se desplaza a pie sin tener la condición de conductor. También existen supuestos específicos, como empujar un coche infantil o llevar a pie un ciclo o ciclomotor de dos ruedas.',
  'Definiciones básicas / Peatón',
  'easy',
  NULL,
  true,
  53,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 53 (L01-WEB-028)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 53
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Que, sin ser conductor, transita a pie por las vías públicas.', true, 1 from q union all
select q.id, 'A cuyo cargo está un animal o animales.', false, 2 from q union all
select q.id, 'Que circula con una bicicleta.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 54: L01-WEB-029 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Las personas que conducen a pie una motocicleta se consideran...',
  '',
  'Quien lleva a pie una motocicleta conserva la consideración de conductor. La excepción de peatón se refiere a ciclos y ciclomotores de dos ruedas.',
  'Definiciones básicas / Peatón / Motocicleta llevada a pie',
  'medium',
  NULL,
  true,
  54,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 54 (L01-WEB-029)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 54
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Peatones.', false, 1 from q union all
select q.id, 'Conductores.', true, 2 from q union all
select q.id, 'Ambas respuestas son correctas.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 55: L01-WEB-030 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es una bicicleta según la definición de tráfico?',
  '',
  'La bicicleta es un ciclo de dos ruedas. Un ciclo tiene al menos dos ruedas y se mueve exclusiva o principalmente por energía muscular.',
  'Calificación de los vehículos / Bicicleta',
  'easy',
  NULL,
  true,
  55,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 55 (L01-WEB-030)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 55
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un peatón, incluso cuando se conduce montado en ella.', false, 1 from q union all
select q.id, 'Un ciclo de dos ruedas.', true, 2 from q union all
select q.id, 'Cualquier vehículo de dos o más ruedas con motor.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 56: L01-WEB-031 | difficulty='Difícil' -> hard
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Una bicicleta con pedaleo asistido mantiene la consideración de ciclo si...',
  '',
  'La asistencia es auxiliar al pedaleo: potencia nominal continua máxima de 250 W, reducción progresiva de la ayuda e interrupción antes de 25 km/h o al dejar de pedalear.',
  'Calificación de los vehículos / Bicicleta de pedaleo asistido',
  'hard',
  NULL,
  true,
  56,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 56 (L01-WEB-031)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 56
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'El motor eléctrico auxiliar no supera 250 W, su ayuda disminuye progresivamente y se interrumpe antes de alcanzar 25 km/h o al dejar de pedalear.', true, 1 from q union all
select q.id, 'El motor impulsa por sí solo la bicicleta a cualquier velocidad, aunque no se pedalee.', false, 2 from q union all
select q.id, 'No tiene pedales y el motor supera 1.000 W.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 57: L01-WEB-032 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'La ''tara'' de un vehículo es:',
  '',
  'La tara es la masa del vehículo sin personal de servicio, pasajeros ni carga, con su equipo fijo autorizado y dotación correspondiente.',
  'Calificación de los vehículos / Tara',
  'medium',
  NULL,
  true,
  57,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 57 (L01-WEB-032)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 57
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Su masa en vacío, sin ocupantes ni carga, pero con combustible y equipo fijo.', true, 1 from q union all
select q.id, 'La carga máxima que puede transportar.', false, 2 from q union all
select q.id, 'La suma de la masa del vehículo y de sus ocupantes.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 58: L01-WEB-033 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'En la clasificación europea a la que remite el Reglamento General de Vehículos, ¿qué categoría corresponde al cuadriciclo ligero?',
  '',
  'El cuadriciclo ligero corresponde a la categoría europea L6e. L7e corresponde al cuadriciclo pesado y O1 a determinados remolques ligeros.',
  'Calificación de los vehículos / Cuadriciclo ligero',
  'medium',
  NULL,
  true,
  58,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 58 (L01-WEB-033)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 58
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'L6e.', true, 1 from q union all
select q.id, 'L7e.', false, 2 from q union all
select q.id, 'O1.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 59: L01-WEB-034 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es un vehículo mixto adaptable?',
  '',
  'Es un automóvil especialmente dispuesto para transportar, simultáneamente o no, mercancías y personas hasta un máximo de nueve, incluido el conductor.',
  'Calificación de los vehículos / Vehículo mixto adaptable',
  'medium',
  NULL,
  true,
  59,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 59 (L01-WEB-034)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 59
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un vehículo diseñado únicamente para transportar mercancías, sin plazas para pasajeros.', false, 1 from q union all
select q.id, 'Un vehículo destinado exclusivamente al transporte de más de nueve personas.', false, 2 from q union all
select q.id, 'Un automóvil para transportar mercancías y hasta nueve personas, incluido el conductor, simultáneamente o no.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 60: L01-WEB-035 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué definición corresponde a un derivado de turismo?',
  '',
  'Conserva la carrocería del turismo del que procede, tiene una sola fila de asientos y se destina a servicios o al transporte exclusivo de mercancías.',
  'Calificación de los vehículos / Derivado de turismo',
  'medium',
  NULL,
  true,
  60,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 60 (L01-WEB-035)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 60
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un automóvil destinado exclusivamente a transportar personas en varias filas de asientos.', false, 1 from q union all
select q.id, 'Un automóvil para servicios o transporte exclusivo de mercancías, derivado de un turismo del que conserva la carrocería y con una sola fila de asientos.', true, 2 from q union all
select q.id, 'Un automóvil mixto adaptable que permite sustituir carga por personas mediante la adición de asientos.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 61: L01-WEB-036 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es un tren turístico?',
  '',
  'Es un vehículo especial formado por un vehículo tractor y uno o varios remolques para transportar personas con fines turísticos.',
  'Calificación de los vehículos / Tren turístico',
  'easy',
  NULL,
  true,
  61,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 61 (L01-WEB-036)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 61
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un vehículo especial de servicios.', true, 1 from q union all
select q.id, 'Un vehículo especial de obras.', false, 2 from q union all
select q.id, 'Un automóvil.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 62: L01-WEB-037 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Cuál de estas descripciones corresponde a un remolque?',
  '',
  'El remolque carece de propulsión propia y está concebido para ser remolcado por un vehículo de motor.',
  'Calificación de los vehículos / Remolque',
  'easy',
  NULL,
  true,
  62,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 62 (L01-WEB-037)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 62
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un vehículo autopropulsado para transportar mercancías.', false, 1 from q union all
select q.id, 'Un vehículo no autopropulsado diseñado para ser remolcado por un vehículo de motor.', true, 2 from q union all
select q.id, 'Un automóvil destinado principalmente al arrastre de un semirremolque.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 63: L01-WEB-038 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué límite de MMA define a un remolque ligero no agrícola?',
  '',
  'Un remolque ligero tiene una MMA que no supera los 750 kg, incluidos exactamente 750 kg. La clasificación depende de la MMA que consta en la documentación.',
  'Calificación de los vehículos / Remolque ligero',
  'medium',
  NULL,
  true,
  63,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 63 (L01-WEB-038)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 63
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Menos de 750 kg, excluyendo exactamente 750 kg.', false, 1 from q union all
select q.id, 'Hasta 750 kg, incluidos los 750 kg.', true, 2 from q union all
select q.id, 'Más de 750 kg.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 64: L01-WEB-039 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Desde el punto de vista de la circulación, ¿es una motocicleta un automóvil?',
  '',
  'La motocicleta está comprendida en la definición legal de automóvil. Automóvil no equivale únicamente a turismo.',
  'Calificación de los vehículos / Motocicleta / Automóvil',
  'easy',
  NULL,
  true,
  64,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 64 (L01-WEB-039)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 64
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No; los automóviles son únicamente los turismos.', false, 1 from q union all
select q.id, 'Sí; está comprendida en la definición legal de automóvil.', true, 2 from q union all
select q.id, 'Solo si su cilindrada supera los 125 cm³.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 65: L01-WEB-040 | difficulty='Difícil' -> hard
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué criterios de ruedas, cilindrada y velocidad por construcción definen una motocicleta, con o sin sidecar?',
  '',
  'La motocicleta sin sidecar tiene dos ruedas; con sidecar, tres ruedas asimétricas. Se aplican los criterios de cilindrada superior a 50 cm³ si es de combustión interna y/o velocidad máxima por construcción superior a 45 km/h.',
  'Calificación de los vehículos / Motocicleta / Sidecar',
  'hard',
  NULL,
  true,
  65,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 65 (L01-WEB-040)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 65
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Dos ruedas, o tres asimétricas con sidecar, con más de 50 cm³ si es de combustión y/o más de 45 km/h.', true, 1 from q union all
select q.id, 'Dos ruedas sin sidecar y más de 125 cm³ en todo caso, cualquiera que sea su velocidad máxima.', false, 2 from q union all
select q.id, 'Dos ruedas, hasta 50 cm³ y una velocidad máxima por construcción no superior a 45 km/h.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 66: L01-WEB-041 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Pueden ser vehículos especiales tanto un tractor agrícola como un remolque agrícola?',
  '',
  'El tractor agrícola es un vehículo especial autopropulsado; el remolque agrícola es un vehículo especial remolcado.',
  'Calificación de los vehículos / Vehículos especiales agrícolas',
  'medium',
  NULL,
  true,
  66,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 66 (L01-WEB-041)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 66
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No; únicamente el tractor, porque todo vehículo especial debe tener motor.', false, 1 from q union all
select q.id, 'No; únicamente el remolque agrícola, porque el tractor no es especial.', false, 2 from q union all
select q.id, 'Sí; existen vehículos especiales autopropulsados y remolcados.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 67: L01-WEB-042 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué caracteriza a un vehículo de tracción animal?',
  '',
  'Un vehículo de tracción animal se desplaza porque uno o varios animales lo arrastran.',
  'Calificación de los vehículos / Tracción animal',
  'easy',
  NULL,
  true,
  67,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 67 (L01-WEB-042)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 67
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Que circula siempre sobre raíles.', false, 1 from q union all
select q.id, 'Que lo arrastran animales.', true, 2 from q union all
select q.id, 'Que se mueve exclusivamente por el esfuerzo de sus ocupantes.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 68: L01-WEB-043 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Según la definición del Reglamento General de Vehículos, ¿son vehículos a motor los VMP y los ciclos de pedales con pedaleo asistido?',
  '',
  'Estas categorías están expresamente excluidas de la definición general indicada, aunque dispongan de motor eléctrico.',
  'Calificación de los vehículos / VMP y ciclo asistido',
  'medium',
  NULL,
  true,
  68,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 68 (L01-WEB-043)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 68
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí, porque cualquier vehículo con motor eléctrico lo es a estos efectos.', false, 1 from q union all
select q.id, 'No; están expresamente excluidos de esa definición, aunque dispongan de motor eléctrico.', true, 2 from q union all
select q.id, 'Solo los VMP; los ciclos asistidos siempre son automóviles.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 69: L01-WEB-044 | difficulty='Difícil' -> hard
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué diferencia la disposición de las ruedas de un triciclo de motor y de una motocicleta con sidecar?',
  '',
  'El triciclo tiene tres ruedas simétricas respecto al eje longitudinal; la motocicleta con sidecar tiene tres ruedas asimétricas.',
  'Calificación de los vehículos / Triciclo y motocicleta con sidecar',
  'hard',
  NULL,
  true,
  69,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 69 (L01-WEB-044)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 69
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'El triciclo tiene ruedas asimétricas y el sidecar simétricas.', false, 1 from q union all
select q.id, 'Ambos tienen siempre tres ruedas simétricas.', false, 2 from q union all
select q.id, 'El triciclo tiene tres ruedas simétricas respecto al eje longitudinal; la motocicleta con sidecar, tres ruedas asimétricas.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 70: L01-WEB-045 | difficulty='Difícil' -> hard
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué límites de masa en orden de marcha definen un cuatriciclo pesado L7e en la clasificación europea vigente?',
  '',
  'La categoría L7e contempla hasta 450 kg para transporte de pasajeros o 600 kg para mercancías, además de los restantes criterios de clasificación.',
  'Calificación de los vehículos / Cuadriciclo pesado',
  'hard',
  NULL,
  true,
  70,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 70 (L01-WEB-045)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 70
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Hasta 400 kg para transporte de pasajeros o 550 kg para mercancías.', false, 1 from q union all
select q.id, 'Hasta 450 kg para transporte de pasajeros o 600 kg para mercancías.', true, 2 from q union all
select q.id, 'Hasta 750 kg, tanto para pasajeros como para mercancías.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 71: L01-WEB-046 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Un cuatriciclo ligero, ¿se considera un vehículo de motor?',
  '',
  'Respuesta indicada en el test de TodoTest. Debe conservarse la referencia y verificarse contra la definición normativa aplicable al tipo de clasificación preguntado.',
  'Calificación de los vehículos / Cuadriciclo ligero / Vehículo de motor',
  'medium',
  NULL,
  true,
  71,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 71 (L01-WEB-046)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 71
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', true, 1 from q union all
select q.id, 'No.', false, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 72: L01-WEB-047 | difficulty='Difícil' -> hard
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Una bicicleta provista de motor con una potencia no superior a los 0,5 kW, ¿se considera un ciclomotor?',
  '',
  'El test diferencia el ciclo de motor de la bicicleta de pedaleo asistido. La clasificación depende de las condiciones técnicas completas, no solo de la potencia.',
  'Calificación de los vehículos / Bicicleta de pedaleo asistido',
  'hard',
  NULL,
  true,
  72,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 72 (L01-WEB-047)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 72
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí, porque es un ciclomotor.', false, 1 from q union all
select q.id, 'No, puede clasificarse como un ciclo de motor, siempre que cumpla las condiciones establecidas para esta categoría.', true, 2 from q union all
select q.id, 'Sí, es una bicicleta con pedaleo asistido.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 73: L01-WEB-048 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Es considerado vehículo especial...',
  '',
  'El test incluye tanto el tractor agrícola como el remolque agrícola dentro de los vehículos especiales: uno autopropulsado y el otro remolcado.',
  'Calificación de los vehículos / Vehículos especiales agrícolas',
  'easy',
  NULL,
  true,
  73,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 73 (L01-WEB-048)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 73
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'El tractor agrícola.', false, 1 from q union all
select q.id, 'El remolque agrícola.', false, 2 from q union all
select q.id, 'Las dos respuestas anteriores son correctas.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 74: L01-WEB-049 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es un remolque?',
  '',
  'El remolque no dispone de propulsión propia y está destinado a ser arrastrado por otro vehículo.',
  'Calificación de los vehículos / Remolque',
  'easy',
  NULL,
  true,
  74,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 74 (L01-WEB-049)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 74
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un vehículo autopropulsado.', false, 1 from q union all
select q.id, 'Un vehículo no autopropulsado.', true, 2 from q union all
select q.id, 'A y B son incorrectas.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 75: L01-WEB-050 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Se considera conductor a la persona...',
  '',
  'La pregunta distingue la definición general de conductor de los supuestos especiales de peatón y de vehículo de autoescuela.',
  'Definiciones básicas / Conductor',
  'medium',
  NULL,
  true,
  75,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 75 (L01-WEB-050)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 75
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Que conduce a pie un ciclo o ciclomotor de dos ruedas.', false, 1 from q union all
select q.id, 'Que maneja el volante de un vehículo cuando circula en prácticas.', false, 2 from q union all
select q.id, 'Que maneja el mecanismo de dirección o va al mando de un vehículo.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 76: L01-WEB-051 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Un vehículo articulado, ¿es un conjunto de vehículos?',
  '',
  'El vehículo articulado es un conjunto formado por un vehículo de motor acoplado a un semirremolque.',
  'Calificación de los vehículos / Vehículo articulado',
  'easy',
  NULL,
  true,
  76,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 76 (L01-WEB-051)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 76
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', true, 1 from q union all
select q.id, 'No.', false, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 77: L01-WEB-052 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Los peatones se consideran usuarios de la vía?',
  '',
  'Los peatones son usuarios de la vía y están sujetos a los derechos y obligaciones previstos para ellos.',
  'Definiciones básicas / Peatón / Usuario de la vía',
  'easy',
  NULL,
  true,
  77,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 77 (L01-WEB-052)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 77
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', true, 1 from q union all
select q.id, 'No.', false, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 78: L01-WEB-053 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Vehículo es todo aparato...',
  '',
  'La definición se refiere a la aptitud para circular, no a que esté circulando en ese momento ni a que necesariamente tenga motor.',
  'Definiciones básicas / Vehículo',
  'easy',
  NULL,
  true,
  78,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 78 (L01-WEB-053)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 78
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Que está en la vía pública.', false, 1 from q union all
select q.id, 'Que tiene un motor.', false, 2 from q union all
select q.id, 'Apto para circular por las vías públicas.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 79: L01-WEB-054 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Un ciclomotor de dos ruedas es un vehículo con un motor de cilindrada...',
  '',
  'El test recoge los criterios de cilindrada y velocidad por construcción de un ciclomotor de dos ruedas con motor de combustión interna.',
  'Calificación de los vehículos / Ciclomotor',
  'medium',
  NULL,
  true,
  79,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 79 (L01-WEB-054)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 79
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No superior a 50 centímetros cúbicos y una velocidad máxima no superior a 45 km/h.', true, 1 from q union all
select q.id, 'Inferior a 50 centímetros cúbicos.', false, 2 from q union all
select q.id, 'Superior a 50 centímetros cúbicos si es de combustión interna.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 80: L01-WEB-055 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Un cuatriciclo ligero es un automóvil?',
  '',
  'Respuesta indicada por el test; mantenerla como registro de fuente para revisión de la definición legal aplicable.',
  'Calificación de los vehículos / Cuadriciclo ligero / Automóvil',
  'medium',
  NULL,
  true,
  80,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 80 (L01-WEB-055)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 80
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', false, 1 from q union all
select q.id, 'No.', true, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 81: L01-WEB-056 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Un vehículo de tres ruedas puede ser considerado un ciclomotor?',
  '',
  'El test plantea la extensión de la categoría de ciclomotor a vehículos de dos y tres ruedas y cuadriciclos ligeros, según las definiciones técnicas aplicables.',
  'Calificación de los vehículos / Ciclomotor / Tres ruedas',
  'medium',
  NULL,
  true,
  81,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 81 (L01-WEB-056)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 81
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No, solo los de dos ruedas.', false, 1 from q union all
select q.id, 'Sí, de dos ruedas, tres y también los cuatriciclos ligeros.', true, 2 from q union all
select q.id, 'Sí, solo los de dos y tres ruedas.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 82: L01-WEB-057 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Desde el punto de vista de la circulación, ¿es una motocicleta un automóvil?',
  '',
  'La motocicleta está incluida en la definición legal de automóvil. La razón no es simplemente que se mueva por sí misma.',
  'Calificación de los vehículos / Motocicleta / Automóvil',
  'easy',
  NULL,
  true,
  82,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 82 (L01-WEB-057)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 82
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No, porque los automóviles son los turismos.', false, 1 from q union all
select q.id, 'Sí.', true, 2 from q union all
select q.id, 'Sí, porque es un vehículo que se mueve por sí mismo.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 83: L01-WEB-059 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Son remolques ligeros aquellos cuya MMA...',
  '',
  'La categoría de remolque ligero comprende una MMA que no supera los 750 kg.',
  'Calificación de los vehículos / Remolque ligero',
  'medium',
  NULL,
  true,
  83,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 83 (L01-WEB-059)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 83
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Es igual a 750 kg.', false, 1 from q union all
select q.id, 'No supera los 750 kg.', true, 2 from q union all
select q.id, 'Supera los 750 kg.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 84: L01-WEB-060 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Un ciclomotor, ¿tiene motor?',
  '',
  'El ciclomotor tiene motor, aunque la definición general de vehículo de motor en la Ley de Tráfico lo excluya expresamente a esos efectos.',
  'Calificación de los vehículos / Ciclomotor / Vehículo de motor',
  'medium',
  NULL,
  true,
  84,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 84 (L01-WEB-060)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 84
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No.', false, 1 from q union all
select q.id, 'Sí.', true, 2 from q union all
select q.id, 'Sí, pero no se considera vehículo de motor.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 85: L01-WEB-061 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'El automóvil es un vehículo de motor que sirve normalmente...',
  '',
  'La definición de automóvil incluye el transporte de personas o cosas, o la tracción de otros vehículos con ese fin; los vehículos especiales se excluyen.',
  'Calificación de los vehículos / Automóvil',
  'easy',
  NULL,
  true,
  85,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 85 (L01-WEB-061)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 85
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Para la realización de trabajos agrícolas.', false, 1 from q union all
select q.id, 'Para transportar personas o cosas o ambas a la vez, o para la tracción de otros vehículos con ese fin.', true, 2 from q union all
select q.id, 'Para realizar obras o determinados servicios.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 86: L01-WEB-062 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Un vehículo mixto, ¿es un automóvil?',
  '',
  'El vehículo mixto adaptable está incluido en la categoría de automóvil.',
  'Calificación de los vehículos / Vehículo mixto adaptable',
  'easy',
  NULL,
  true,
  86,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 86 (L01-WEB-062)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 86
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No.', false, 1 from q union all
select q.id, 'Sí.', true, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 87: L01-WEB-063 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Cuál de los siguientes vehículos es un ciclo?',
  '',
  'La bicicleta es un ciclo; el ciclomotor pertenece a una categoría distinta.',
  'Calificación de los vehículos / Ciclo / Bicicleta',
  'easy',
  NULL,
  true,
  87,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 87 (L01-WEB-063)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 87
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'El ciclomotor.', false, 1 from q union all
select q.id, 'La bicicleta.', true, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 88: L01-WEB-064 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Son remolques o semirremolques pesados aquellos que tienen una masa máxima autorizada...',
  '',
  'La categoría pesada se refiere a MMA superior a 750 kg, frente al remolque ligero que no supera ese límite.',
  'Calificación de los vehículos / Remolque / Semirremolque pesado',
  'medium',
  NULL,
  true,
  88,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 88 (L01-WEB-064)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 88
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Igual a 750 kg.', false, 1 from q union all
select q.id, 'Que supera los 750 kg.', true, 2 from q union all
select q.id, 'Que no supera los 750 kg.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 89: L01-WEB-065 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Un semirremolque es un...',
  '',
  'El semirremolque transmite parte de su masa al vehículo tractor, a diferencia del remolque completo.',
  'Calificación de los vehículos / Semirremolque',
  'medium',
  NULL,
  true,
  89,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 89 (L01-WEB-065)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 89
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Vehículo no autopropulsado que, al acoplarse a un automóvil, le transmite parte de su masa.', true, 1 from q union all
select q.id, 'Vehículo diseñado para ser remolcado por un vehículo de motor.', false, 2 from q union all
select q.id, 'Vehículo diseñado para acoplarse a un automóvil mediante un enganche, sin transmitirle parte de su masa.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 90: L01-WEB-067 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Las personas que circulan en una silla de ruedas con motor, ¿son peatones?',
  '',
  'Las personas que circulan al paso en silla de ruedas, con o sin motor, tienen consideración de peatones.',
  'Definiciones básicas / Peatón / Silla de ruedas',
  'easy',
  NULL,
  true,
  90,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 90 (L01-WEB-067)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 90
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No, porque pueden circular por la calzada.', false, 1 from q union all
select q.id, 'Sí.', true, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 91: L01-WEB-068 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Un tren de carretera se considera un vehículo de motor?',
  '',
  'El tren de carretera es un conjunto constituido por vehículo de motor y remolque; se considera vehículo de motor en esta clasificación.',
  'Calificación de los vehículos / Tren de carretera',
  'medium',
  NULL,
  true,
  91,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 91 (L01-WEB-068)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 91
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'No.', false, 1 from q union all
select q.id, 'Sí.', true, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 92: L01-WEB-069 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿La persona que arrastra un coche de niño es considerada peatón?',
  '',
  'La definición de peatón incluye a quien empuja o arrastra un coche de niño.',
  'Definiciones básicas / Peatón / Coche infantil',
  'easy',
  NULL,
  true,
  92,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 92 (L01-WEB-069)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 92
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', true, 1 from q union all
select q.id, 'No.', false, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 93: L01-WEB-071 | difficulty='Media' -> medium
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Un trolebús, ¿se considera un vehículo de motor?',
  '',
  'El trolebús se incluye en la definición de autobús o autocar y, por tanto, es vehículo de motor; no debe confundirse con el tranvía.',
  'Calificación de los vehículos / Trolebús',
  'medium',
  NULL,
  true,
  93,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 93 (L01-WEB-071)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 93
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', true, 1 from q union all
select q.id, 'No.', false, 2 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 94: L01-WEB-072 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Ciclo es el vehículo de...',
  '',
  'La definición de ciclo exige al menos dos ruedas y accionamiento mediante el esfuerzo muscular, normalmente por pedales o manivelas.',
  'Calificación de los vehículos / Ciclo',
  'easy',
  NULL,
  true,
  94,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 94 (L01-WEB-072)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 94
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Dos ruedas accionado con un motor.', false, 1 from q union all
select q.id, 'Dos o más ruedas accionado con un motor o con pedales.', false, 2 from q union all
select q.id, 'Dos ruedas por lo menos, accionado por su conductor mediante pedales o manivelas.', true, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 95: L01-WEB-073 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Es considerado vehículo especial...',
  '',
  'El test incluye el tractor agrícola y el remolque agrícola entre los vehículos especiales, autopropulsado y remolcado respectivamente.',
  'Calificación de los vehículos / Vehículos especiales',
  'easy',
  NULL,
  true,
  95,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 95 (L01-WEB-073)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 95
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Las dos respuestas anteriores son correctas.', true, 1 from q union all
select q.id, 'El remolque agrícola.', false, 2 from q union all
select q.id, 'El tractor agrícola.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 96: L01-WEB-074 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué es un tren turístico?',
  '',
  'El tren turístico es un vehículo especial de servicios.',
  'Calificación de los vehículos / Tren turístico',
  'easy',
  NULL,
  true,
  96,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 96 (L01-WEB-074)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 96
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Un vehículo especial de servicios.', true, 1 from q union all
select q.id, 'Un vehículo especial en curvas.', false, 2 from q union all
select q.id, 'Un automóvil.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 97: L01-WEB-075 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Los vehículos especiales son…',
  '',
  'Los vehículos especiales pueden ser autopropulsados o remolcados.',
  'Calificación de los vehículos / Vehículos especiales / Tipos',
  'easy',
  NULL,
  true,
  97,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 97 (L01-WEB-075)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 97
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Autopropulsados y remolcados.', true, 1 from q union all
select q.id, 'Únicamente agrícolas.', false, 2 from q union all
select q.id, 'Vehículos sin motor.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 98: L01-WEB-076 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'El automóvil es un vehículo de motor que sirve normalmente…',
  '',
  'La definición de automóvil comprende el transporte de personas o cosas y la tracción de otros vehículos con ese fin; los vehículos especiales se excluyen.',
  'Calificación de los vehículos / Automóvil',
  'easy',
  NULL,
  true,
  98,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 98 (L01-WEB-076)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 98
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Para transportar personas o cosas o ambas a la vez, o para la tracción de otros vehículos con ese fin.', true, 1 from q union all
select q.id, 'Para la realización de trabajos agrícolas.', false, 2 from q union all
select q.id, 'Para realizar obras o determinados servicios.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 99: L01-WEB-077 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  'Las personas que circulan en una silla de ruedas con motor, ¿son peatones?',
  '',
  'La normativa contempla como peatones a las personas que circulan al paso en silla de ruedas, con o sin motor.',
  'Definiciones básicas / Peatón / Silla de ruedas',
  'easy',
  NULL,
  true,
  99,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 99 (L01-WEB-077)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 99
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Sí.', true, 1 from q union all
select q.id, 'No, porque circulan por la calzada.', false, 2 from q union all
select q.id, 'Opción no visible en el extracto consultado.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- Question 100: L01-WEB-078 | difficulty='Fácil' -> easy
insert into public.questions (
  lesson_id, question_type, prompt, explanation_darija, explanation_spanish,
  category, difficulty, image_path, is_published, position, correction_video_path
)
values (
  (select id from public.lessons where code = 'L01' limit 1),
  'single',
  '¿Qué clases de vehículos especiales existen?',
  '',
  'La clasificación contempla vehículos especiales autopropulsados y remolcados.',
  'Calificación de los vehículos / Vehículos especiales / Tipos',
  'easy',
  NULL,
  true,
  100,
  null
)
on conflict (lesson_id, position) do update
set
  question_type = excluded.question_type,
  prompt = excluded.prompt,
  explanation_darija = excluded.explanation_darija,
  explanation_spanish = excluded.explanation_spanish,
  category = excluded.category,
  difficulty = excluded.difficulty,
  image_path = excluded.image_path,
  is_published = excluded.is_published,
  correction_video_path = excluded.correction_video_path,
  updated_at = now();

-- Options for Question 100 (L01-WEB-078)
with q as (
  select id from public.questions
  where lesson_id = (select id from public.lessons where code = 'L01' limit 1)
    and position = 100
  limit 1
)
insert into public.question_options (question_id, text, is_correct, sort_order)
select q.id, 'Vehículos especiales remolcados y autopropulsados.', true, 1 from q union all
select q.id, 'Vehículos especiales remolcados.', false, 2 from q union all
select q.id, 'Vehículos especiales autopropulsados.', false, 3 from q
on conflict (question_id, sort_order) do update
set
  text = excluded.text,
  is_correct = excluded.is_correct,
  updated_at = now();

-- =============================================================================
-- 4. Verification query
-- =============================================================================

select
  q.position,
  q.prompt,
  q.explanation_spanish,
  q.difficulty,
  q.is_published,
  count(o.id) as option_count
from public.questions q
left join public.question_options o on o.question_id = q.id
where q.lesson_id = (select id from public.lessons where code = 'L01' limit 1)
group by q.id, q.position, q.prompt, q.explanation_spanish, q.difficulty, q.is_published
order by q.position;