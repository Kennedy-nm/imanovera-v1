-- 19a 014_recordings.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 19). Run 013 first.

-- A private place for screen recordings. 50 MB per file is the limit of the free Supabase plan;
-- raise it here (and in Supabase > Storage settings) if you move to a paid plan.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recordings', 'recordings', false, 52428800, array['video/mp4','video/quicktime','video/webm'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table public.recordings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  path text not null,
  file_name text not null default '',
  size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);
create index recordings_owner_idx on public.recordings (owner_id, created_at desc);

alter table public.recordings enable row level security;
create policy "own recordings" on public.recordings for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
