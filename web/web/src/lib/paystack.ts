// 9b paystack.ts
// Server-only: uses the Paystack secret key and the Supabase secret key.
import crypto from 'node:crypto';
import {createAdminClient} from '@/lib/supabase/admin';
import {PACKS, PACK_VALID_DAYS, PLANS} from '@/lib/pricing';

const API = 'https://api.paystack.co';

export async function paystack<T>(path: string, init?: {method?: string; body?: unknown}): Promise<T> {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error('Missing PAYSTACK_SECRET_KEY');
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? 'GET',
    headers: {Authorization: `Bearer ${key}`, 'Content-Type': 'application/json'},
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.status) throw new Error(`Paystack ${res.status}: ${json?.message ?? 'request failed'}`);
  return json.data as T;
}

// The Paystack plan code for each of our plans comes from .env.local (it is different in test and live mode).
const PLAN_ENV: Record<string, string> = {
  starter: 'PAYSTACK_PLAN_STARTER',
  creator: 'PAYSTACK_PLAN_CREATOR',
  studio: 'PAYSTACK_PLAN_STUDIO',
};
export const planCodeFor = (planId: string): string | undefined => process.env[PLAN_ENV[planId] ?? ''] || undefined;
export const planIdFromCode = (code: string): string | undefined =>
  PLANS.find((p) => planCodeFor(p.id) === code)?.id;

export type PaystackTx = {
  status?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  metadata?: {userId?: string; sku?: string} | string | null;
  customer?: {customer_code?: string; email?: string} | null;
  plan?: string | {plan_code?: string} | null;
  plan_object?: {plan_code?: string} | null;
};

function planCodeOf(tx: PaystackTx): string | undefined {
  if (typeof tx.plan === 'string' && tx.plan) return tx.plan;
  if (tx.plan && typeof tx.plan === 'object' && tx.plan.plan_code) return tx.plan.plan_code;
  return tx.plan_object?.plan_code || undefined;
}

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const addMonth = (d: Date) => {
  const x = new Date(d);
  x.setMonth(x.getMonth() + 1);
  return x;
};

export type ApplyResult =
  | {ok: true; kind: 'plan' | 'pack'; credits: number; already: boolean; ownerId: string}
  | {ok: false; reason: string};

// Turns a successful Paystack payment into credits. Safe to run twice for the same payment:
// the payment reference is stored, so credits can only be given once.
export async function applyCharge(tx: PaystackTx): Promise<ApplyResult> {
  if (tx.status !== 'success' || !tx.reference) return {ok: false, reason: 'not_paid'};
  if (tx.currency !== 'USD') return {ok: false, reason: 'wrong_currency'};

  const admin = createAdminClient();
  const meta = tx.metadata && typeof tx.metadata === 'object' ? tx.metadata : {};
  const customerCode = tx.customer?.customer_code ?? null;

  // Who paid: set when the checkout was started; for monthly renewals we look the customer up.
  let ownerId: string | null = meta.userId ?? null;
  if (!ownerId && customerCode) {
    const {data} = await admin.from('billing_customers').select('owner_id').eq('customer_code', customerCode).maybeSingle();
    ownerId = (data?.owner_id as string | undefined) ?? null;
  }
  if (!ownerId) return {ok: false, reason: 'unknown_customer'};

  // What was bought, and what it should have cost. We never trust the amount the browser claims.
  const code = planCodeOf(tx);
  const planId = code ? planIdFromCode(code) : PLANS.find((p) => p.id === meta.sku)?.id;
  if (code && !planId) return {ok: false, reason: 'unknown_plan'};

  let kind: 'plan' | 'pack';
  let credits: number;
  let expires: Date;
  let expectedCents: number;
  if (planId) {
    const plan = PLANS.find((p) => p.id === planId)!;
    kind = 'plan';
    credits = plan.credits;
    expectedCents = plan.priceUsd * 100;
    expires = addMonth(new Date());
  } else {
    const pack = PACKS.find((p) => p.id === meta.sku);
    if (!pack) return {ok: false, reason: 'unknown_item'};
    kind = 'pack';
    credits = pack.credits;
    expectedCents = pack.priceUsd * 100;
    expires = addDays(new Date(), PACK_VALID_DAYS);
  }
  if (tx.amount !== expectedCents) {
    console.error(`Paystack amount mismatch for ${tx.reference}: got ${tx.amount}, expected ${expectedCents}`);
    return {ok: false, reason: 'amount_mismatch'};
  }

  const {error} = await admin.from('credit_grants').insert({
    owner_id: ownerId,
    kind,
    amount: credits,
    remaining: credits,
    expires_at: expires.toISOString(),
    source_ref: `paystack:${tx.reference}`,
  });
  if (error) {
    if (error.code === '23505') return {ok: true, kind, credits, already: true, ownerId};
    throw error;
  }

  if (customerCode) {
    const {error: custError} = await admin
      .from('billing_customers')
      .upsert({owner_id: ownerId, customer_code: customerCode, email: tx.customer?.email ?? ''}, {onConflict: 'owner_id'});
    if (custError) console.error('billing_customers upsert failed', custError.message);
  }
  if (kind === 'plan' && planId) {
    const {error: subError} = await admin.from('subscriptions').upsert(
      {
        owner_id: ownerId,
        plan_id: planId,
        status: 'active',
        current_period_end: expires.toISOString(),
        updated_at: new Date().toISOString(),
      },
      {onConflict: 'owner_id'},
    );
    if (subError) console.error('subscriptions upsert failed', subError.message);
  }
  return {ok: true, kind, credits, already: false, ownerId};
}

// Checks that a webhook really came from Paystack: a hash of the raw body, made with our secret key.
export function validSignature(rawBody: string, header: string | null): boolean {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || !header) return false;
  const expected = crypto.createHmac('sha512', key).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(header.trim(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
