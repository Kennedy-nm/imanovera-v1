-- 22a 017_campaigns.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 22). Run 009 first.

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  goal text not null default '',
  start_date date not null,
  end_date date not null,
  status text not null default 'draft' check (status in ('draft','active','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index campaigns_owner_idx on public.campaigns (owner_id, start_date desc);

create table public.campaign_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  kind text not null check (kind in ('video','graphic','social','note')),
  title text not null,
  notes text not null default '',
  platform text not null default '',
  planned_date date not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index campaign_items_campaign_idx on public.campaign_items (campaign_id, planned_date);
create index campaign_items_owner_idx on public.campaign_items (owner_id, planned_date);

alter table public.campaigns enable row level security;
alter table public.campaign_items enable row level security;
create policy "own campaigns" on public.campaigns for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own campaign items" on public.campaign_items for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
