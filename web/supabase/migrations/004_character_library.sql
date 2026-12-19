-- 8c 004_character_library.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 8c).

-- Characters no longer have to belong to a series: they live in one library and you choose them for each episode.
alter table public.characters alter column series_id drop not null;

drop policy "own characters" on public.characters;

create policy "own characters" on public.characters for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (
      series_id is null
      or exists (select 1 from public.series s where s.id = series_id and s.owner_id = (select auth.uid()))
    )
  );
