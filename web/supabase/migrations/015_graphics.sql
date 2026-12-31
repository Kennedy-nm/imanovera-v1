-- 20a 015_graphics.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 20). Run 009 first.

create table public.graphics (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  title text not null,
  preset text not null,
  purpose text not null default 'promo',
  spec jsonb not null,
  bg_prompt text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index graphics_owner_idx on public.graphics (owner_id, updated_at desc);
create index graphics_product_idx on public.graphics (product_id);

alter table public.graphics enable row level security;
create policy "own graphics" on public.graphics for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
