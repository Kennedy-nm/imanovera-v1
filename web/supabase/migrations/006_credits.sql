-- 9a 006_credits.sql
-- RUN THIS ONCE in the Supabase SQL Editor (Part 9a).

-- Every block of credits a person owns: a free trial, a monthly plan, a bought pack, a refund or a manual adjustment.
create table public.credit_grants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('trial','plan','pack','refund','adjust')),
  amount int not null check (amount > 0),
  remaining int not null check (remaining >= 0),
  expires_at timestamptz,
  source_ref text unique, -- for example a payment reference: it makes sure a payment is only counted once
  created_at timestamptz not null default now()
);
create index credit_grants_owner_idx on public.credit_grants (owner_id);

-- Every time credits were used. "consumed" remembers which blocks they came from, so a refund can put them back.
create table public.credit_spends (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  amount int not null check (amount > 0),
  reason text not null,
  ref text,
  consumed jsonb not null default '[]'::jsonb,
  refunded boolean not null default false,
  created_at timestamptz not null default now()
);
create index credit_spends_owner_idx on public.credit_spends (owner_id, created_at desc);

alter table public.credit_grants enable row level security;
alter table public.credit_spends enable row level security;

-- People can see their own credits. Only the server can change them.
create policy "see own grants" on public.credit_grants for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "see own spends" on public.credit_spends for select to authenticated
  using (owner_id = (select auth.uid()));

-- Credits that can be used right now.
create or replace function public.credit_balance(p_owner uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(remaining), 0)::int
  from public.credit_grants
  where owner_id = p_owner and (expires_at is null or expires_at > now());
$$;

-- Uses credits, taking from the blocks that expire soonest first. Fails with "insufficient_credits" if there are not enough.
create or replace function public.spend_credits(p_owner uuid, p_amount int, p_reason text, p_ref text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_left int := p_amount;
  v_take int;
  v_id uuid;
  v_consumed jsonb := '[]'::jsonb;
  g record;
begin
  if p_amount <= 0 then raise exception 'bad_amount'; end if;

  -- Lock this person's blocks so two actions at the same moment cannot spend the same credits twice.
  perform 1 from public.credit_grants where owner_id = p_owner for update;

  if public.credit_balance(p_owner) < p_amount then
    raise exception 'insufficient_credits';
  end if;

  for g in
    select id, remaining from public.credit_grants
    where owner_id = p_owner and remaining > 0 and (expires_at is null or expires_at > now())
    order by expires_at nulls last, created_at
  loop
    exit when v_left = 0;
    v_take := least(g.remaining, v_left);
    update public.credit_grants set remaining = remaining - v_take where id = g.id;
    v_consumed := v_consumed || jsonb_build_object('grant', g.id, 'amount', v_take);
    v_left := v_left - v_take;
  end loop;

  insert into public.credit_spends (owner_id, amount, reason, ref, consumed)
  values (p_owner, p_amount, p_reason, p_ref, v_consumed)
  returning id into v_id;
  return v_id;
end $$;

-- Puts the credits of one use back (once only).
create or replace function public.refund_credits(p_spend uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  s record;
  c jsonb;
begin
  select * into s from public.credit_spends where id = p_spend and not refunded for update;
  if not found then return; end if;
  for c in select value from jsonb_array_elements(s.consumed) loop
    update public.credit_grants set remaining = remaining + (c->>'amount')::int where id = (c->>'grant')::uuid;
  end loop;
  update public.credit_spends set refunded = true where id = p_spend;
end $$;

-- Gives the free trial credits, once per person, ever.
create or replace function public.ensure_trial_credits(p_owner uuid, p_amount int, p_days int)
returns void language sql security definer set search_path = public as $$
  insert into public.credit_grants (owner_id, kind, amount, remaining, expires_at, source_ref)
  values (p_owner, 'trial', p_amount, p_amount, now() + make_interval(days => p_days), 'trial:' || p_owner::text)
  on conflict (source_ref) do nothing;
$$;

-- Only the server (with the secret key) may call these.
revoke execute on function public.credit_balance(uuid) from public, anon, authenticated;
revoke execute on function public.spend_credits(uuid, int, text, text) from public, anon, authenticated;
revoke execute on function public.refund_credits(uuid) from public, anon, authenticated;
revoke execute on function public.ensure_trial_credits(uuid, int, int) from public, anon, authenticated;
grant execute on function public.credit_balance(uuid) to service_role;
grant execute on function public.spend_credits(uuid, int, text, text) to service_role;
grant execute on function public.refund_credits(uuid) to service_role;
grant execute on function public.ensure_trial_credits(uuid, int, int) to service_role;

-- An export remembers what it cost, so a failed or cancelled export can be refunded.
alter table public.render_jobs add column spend_id uuid;
