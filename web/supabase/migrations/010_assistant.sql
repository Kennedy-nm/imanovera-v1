-- 15a 010_assistant.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 15). Run 009 first.

create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index assistant_messages_idx on public.assistant_messages (product_id, created_at);

create table public.marketing_recommendations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  purpose text not null default '',
  audience text not null default '',
  format text not null default '',
  duration_sec int,
  key_message text not null default '',
  call_to_action text not null default '',
  reason text not null default '',
  status text not null default 'suggested' check (status in ('suggested','saved','dismissed')),
  created_at timestamptz not null default now()
);
create index marketing_recommendations_idx on public.marketing_recommendations (product_id, created_at desc);

create table public.marketing_strategies (
  product_id uuid primary key references public.products(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  strategy jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.assistant_messages enable row level security;
alter table public.marketing_recommendations enable row level security;
alter table public.marketing_strategies enable row level security;

create policy "own messages" on public.assistant_messages for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own recommendations" on public.marketing_recommendations for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own strategies" on public.marketing_strategies for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
