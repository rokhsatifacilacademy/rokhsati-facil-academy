-- Rokhsati Fácil Academy — L01 Questions Seed ("Definiciones y tipos de vehículos")
-- Source: L01_Preguntas.xlsx — first 25 rows parsed (L01-001 to L01-025), UTF-8 preserved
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

-- =============================================================================
-- Verification query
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
