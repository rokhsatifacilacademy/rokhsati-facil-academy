-- Rokhsati Fácil Academy — add thumbnail_path to units/chapters.
--
-- Units previously had no image column, so chapter headers fell back to
-- dark U01 / U02 circle badges. This adds a nullable thumbnail_path so each
-- unit can have its own chapter image stored in the private academy-videos
-- bucket and served via /api/units/{unitId}/thumbnail.

alter table public.units
  add column if not exists thumbnail_path text;

comment on column public.units.thumbnail_path is
  'Storage object key (relative path inside academy-videos bucket) for the unit/chapter thumbnail image.';

-- RLS: units already has RLS enabled and select granted to anon/authenticated.
-- Published units are readable by anyone; the thumbnail signed-url endpoint
-- performs its own authorization before issuing a URL.

create index if not exists units_thumbnail_path_idx
  on public.units (thumbnail_path)
  where thumbnail_path is not null;
