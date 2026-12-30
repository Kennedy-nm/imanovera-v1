-- 14a 009_products.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 14).

create table public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null default 'other'
    check (category in ('saas','app','ebook','course','template','plugin','other')),
  description text not null default '',
  website_url text,
  target_audience text not null default '',
  main_problem text not null default '',
  benefits jsonb not null default '[]'::jsonb,
  features jsonb not null default '[]'::jsonb,
  pricing text not null default '',
  call_to_action text not null default '',
  brand_colours jsonb not null default '[]'::jsonb,
  analysis jsonb,
  analysis_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_owner_idx on public.products (owner_id, updated_at desc);

-- Screenshots, logos and photos that belong to a product. The files live in the private 'assets' bucket.
create table public.product_assets (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'screenshot' check (kind in ('screenshot','logo','photo','reference')),
  path text not null,
  file_name text not null default '',
  created_at timestamptz not null default now()
);
create index product_assets_product_idx on public.product_assets (product_id);

-- A copy of the old values every time a profile is edited, so history is never lost.
create table public.product_revisions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index product_revisions_product_idx on public.product_revisions (product_id, created_at desc);

alter table public.products enable row level security;
alter table public.product_assets enable row level security;
alter table public.product_revisions enable row level security;

create policy "own products" on public.products for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own product assets" on public.product_assets for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "see own revisions" on public.product_revisions for select to authenticated
  using (owner_id = (select auth.uid()));
