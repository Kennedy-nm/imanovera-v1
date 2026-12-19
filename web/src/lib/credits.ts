// 9a credits.ts
// Server-only: uses the secret key. Never import this from a page or a 'use client' file.
import {NextResponse} from 'next/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {TRIAL_CREDITS, TRIAL_DAYS} from '@/lib/pricing';

export type Charge = {ok: true; id: string} | {ok: false; balance: number};

// New people get their free trial credits the first time we look at their credits.
async function ensureTrial(userId: string) {
  const admin = createAdminClient();
  const {error} = await admin.rpc('ensure_trial_credits', {
    p_owner: userId,
    p_amount: TRIAL_CREDITS,
    p_days: TRIAL_DAYS,
  });
  if (error) console.error('ensure_trial_credits failed', error.message);
}

export async function creditBalance(userId: string): Promise<number> {
  await ensureTrial(userId);
  const admin = createAdminClient();
  const {data, error} = await admin.rpc('credit_balance', {p_owner: userId});
  if (error) throw error;
  return (data as number | null) ?? 0;
}

// Takes credits. Returns ok:false (and takes nothing) when there are not enough.
export async function spendCredits(userId: string, amount: number, reason: string, ref?: string): Promise<Charge> {
  await ensureTrial(userId);
  const admin = createAdminClient();
  const {data, error} = await admin.rpc('spend_credits', {
    p_owner: userId,
    p_amount: amount,
    p_reason: reason,
    p_ref: ref ?? null,
  });
  if (error) {
    if (error.message.includes('insufficient_credits')) {
      return {ok: false, balance: await creditBalance(userId)};
    }
    throw error;
  }
  return {ok: true, id: data as string};
}

// Gives back what one spendCredits call took. Safe to call twice.
export async function refundCredits(spendId: string | null | undefined) {
  if (!spendId) return;
  try {
    const admin = createAdminClient();
    const {error} = await admin.rpc('refund_credits', {p_spend: spendId});
    if (error) console.error('refund_credits failed', error.message);
  } catch (e) {
    console.error('refund_credits failed', e);
  }
}

export function notEnoughCredits(balance: number, needed: number) {
  return NextResponse.json(
    {error: `Not enough credits: this needs ${needed} and you have ${balance}.`, code: 'insufficient_credits'},
    {status: 402},
  );
}
