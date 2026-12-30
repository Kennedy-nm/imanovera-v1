-- 18a 013_walkthroughs.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 18). Run 009 first.

create table public.walkthroughs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  title text not null,
  format text not null default 'landscape' check (format in ('landscape','portrait','square')),
  tone text not null default 'friendly',
  language text not null default 'English',
  goal text not null default '',
  steps jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index walkthroughs_owner_idx on public.walkthroughs (owner_id, updated_at desc);
create index walkthroughs_product_idx on public.walkthroughs (product_id);

alter table public.walkthroughs enable row level security;
create policy "own walkthroughs" on public.walkthroughs for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
