-- 21a 016_social.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 21). Run 009 first.

create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  script_id uuid references public.scripts(id) on delete set null,
  graphic_id uuid references public.graphics(id) on delete set null,
  platform text not null,
  title text not null default '',
  description text not null default '',
  hashtags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','ready','published')),
  published_url text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index social_owner_idx on public.social_posts (owner_id, updated_at desc);
create index social_product_idx on public.social_posts (product_id);

alter table public.social_posts enable row level security;
create policy "own social posts" on public.social_posts for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
