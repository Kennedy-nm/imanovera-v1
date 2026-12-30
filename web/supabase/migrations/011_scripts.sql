-- 16a 011_scripts.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 16). Run 009 and 010 first.

create table public.scripts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  recommendation_id uuid references public.marketing_recommendations(id) on delete set null,
  title text not null,
  format text not null default 'landscape' check (format in ('landscape','portrait')),
  tone text not null default 'friendly',
  platform text not null default 'youtube',
  language text not null default 'English',
  target_seconds int not null default 60,
  sections jsonb not null default '[]'::jsonb,
  script_status text not null default 'draft' check (script_status in ('draft','approved')),
  storyboard jsonb,
  storyboard_status text not null default 'none' check (storyboard_status in ('none','draft','approved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index scripts_owner_idx on public.scripts (owner_id, updated_at desc);
create index scripts_product_idx on public.scripts (product_id);

alter table public.scripts enable row level security;
create policy "own scripts" on public.scripts for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
