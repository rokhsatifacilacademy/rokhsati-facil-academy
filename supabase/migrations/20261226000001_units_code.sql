-- Rokhsati Fácil Academy — add code column to units/chapters.
--
-- Units previously had no stable code (U01, U02, ...) stored in the database,
-- so chapter headers fell back to the "بدون وحدة (عام)" localized string.
-- This adds a nullable `code` column so each unit carries its own admin-set
-- code, and the frontend can render `{unit.code}: {unit.title}` dynamically.

alter table public.units
  add column if not exists code text;

comment on column public.units.code is
  'Admin-set chapter code (e.g. U01, U02, U03) displayed in the chapter header.';

create index if not exists units_code_idx
  on public.units (code)
  where code is not null;
