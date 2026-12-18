-- 8a 002_series_characters.sql
-- ALREADY APPLIED in Supabase (run in step 7a). Kept here for the record only; do not run again.

-- Series get a narrator voice and an art style.
alter table public.series
  add column narrator_voice text not null default 'alloy'
    check (narrator_voice in ('alloy','ash','coral','echo','fable','nova','onyx','sage','shimmer')),
  add column style_key text not null default 'flat-cartoon'
    check (style_key in ('flat-cartoon'));

-- The cast of a series.
create table public.characters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  series_id uuid not null references public.series(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  description text not null check (char_length(description) between 5 and 500),
  image_path text not null,
  created_at timestamptz not null default now()
);
create index characters_series_idx on public.characters(series_id);

-- Extra poses of a character.
create table public.character_poses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '',
  image_path text not null,
  created_at timestamptz not null default now()
);
create index character_poses_character_idx on public.character_poses(character_id);

alter table public.characters enable row level security;
alter table public.character_poses enable row level security;

create policy "own characters" on public.characters for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.series s where s.id = series_id and s.owner_id = (select auth.uid()))
  );

create policy "own poses" on public.character_poses for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.characters c where c.id = character_id and c.owner_id = (select auth.uid()))
  );
