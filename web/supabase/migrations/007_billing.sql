-- 9b 007_billing.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 9b).

-- Links a person to their Paystack customer record, so renewals can be matched to them.
create table public.billing_customers (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  customer_code text not null unique,
  email text not null,
  created_at timestamptz not null default now()
);

-- The monthly plan a person is on (if any).
create table public.subscriptions (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  plan_id text not null,
  subscription_code text,
  status text not null check (status in ('active','cancelling','cancelled','past_due')),
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.billing_customers enable row level security;
alter table public.subscriptions enable row level security;

-- People can see their own plan. Only the server can change it.
create policy "see own subscription" on public.subscriptions for select to authenticated
  using (owner_id = (select auth.uid()));
