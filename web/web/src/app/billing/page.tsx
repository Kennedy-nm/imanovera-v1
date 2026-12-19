// 9b billing page.tsx
'use client';
import {useCallback, useEffect, useState} from 'react';
import {COST, CREDITS_PER_SHORT_VIDEO, PACKS, PACK_VALID_DAYS, PLANS, TRIAL_CREDITS} from '@/lib/pricing';

type Status = {
  balance: number;
  subscription: {planId: string; status: string; periodEnd: string | null; canManage: boolean} | null;
  plansAvailable: boolean;
};

async function callApi<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(
    url,
    body === undefined
      ? undefined
      : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)},
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data as T;
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const videos = (credits: number) => Math.max(1, Math.round(credits / CREDITS_PER_SHORT_VIDEO));

const STATUS_TEXT: Record<string, string> = {
  active: 'Active, renews every month',
  cancelling: 'Ends at the end of this period (it will not renew)',
  cancelled: 'Cancelled',
  past_due: 'Payment problem: please update your card',
};

export default function BillingPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busyId, setBusyId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setStatus(await callApi<Status>('/api/billing/status'));
    } catch (e) {
      setError(message(e));
    }
  }, []);

  useEffect(() => {
    // When Paystack sends the customer back, the web address ends with ?reference=...
    void (async () => {
      const reference = new URLSearchParams(window.location.search).get('reference');
      if (reference) {
        setNote('Checking your payment…');
        try {
          const r = await callApi<{paid: boolean; credits?: number; kind?: string; already?: boolean; status?: string}>(
            `/api/billing/verify?reference=${encodeURIComponent(reference)}`,
          );
          if (r.paid) {
            setNote(
              r.already
                ? 'This payment was already added to your account.'
                : `Thank you! ${r.credits} credits were added to your account.`,
            );
          } else {
            setNote('');
            setError(`The payment was not completed (${r.status}). You have not been charged for credits.`);
          }
        } catch (e) {
          setNote('');
          setError(message(e));
        }
        window.history.replaceState(null, '', '/billing');
      }
      await refresh();
    })();
  }, [refresh]);

  async function buy(sku: string) {
    setBusyId(sku);
    setError('');
    try {
      const d = await callApi<{url: string}>('/api/billing/checkout', {sku});
      window.location.href = d.url;
    } catch (e) {
      setError(message(e));
      setBusyId('');
    }
  }

  async function manage() {
    setBusyId('manage');
    setError('');
    try {
      const d = await callApi<{url: string}>('/api/billing/manage');
      window.location.href = d.url;
    } catch (e) {
      setError(message(e));
      setBusyId('');
    }
  }

  const sub = status?.subscription ?? null;
  const subPlan = sub ? PLANS.find((p) => p.id === sub.planId) : undefined;

  return (
    <main className="mx-auto max-w-3xl p-6">
      <a className="text-sm text-blue-700 underline" href="/">
        ← Back to my videos
      </a>
      <h1 className="mt-2 text-3xl font-bold">Credits and plans</h1>
      <p className="mt-2 rounded bg-yellow-100 px-3 py-2 text-lg font-semibold">
        You have {status ? status.balance : '…'} credits
      </p>
      <p className="mt-2 text-sm text-gray-600">
        New accounts get {TRIAL_CREDITS} free credits to try Imanovera. Costs: a plan {COST.plan} · each picture{' '}
        {COST.picture} · a new pose {COST.pose} · new character options {COST.characterOptions} · voices {COST.voiceScene}{' '}
        per scene · export {COST.export}. If an action fails you get the credits back.
      </p>

      {note && <p className="mt-4 rounded bg-green-100 px-3 py-2 text-green-900">{note}</p>}
      {error && <p className="mt-4 rounded bg-red-50 px-3 py-2 text-red-700">{error}</p>}

      {sub && (
        <section className="mt-6 rounded border p-4">
          <h2 className="font-semibold">Your monthly plan: {subPlan?.name ?? sub.planId}</h2>
          <p className="text-sm text-gray-700">
            {STATUS_TEXT[sub.status] ?? sub.status}
            {sub.periodEnd ? ` · until ${new Date(sub.periodEnd).toLocaleDateString()}` : ''}
          </p>
          {sub.canManage && (
            <button
              className="mt-2 rounded border px-3 py-1 text-sm disabled:opacity-50"
              disabled={busyId !== ''}
              onClick={manage}
            >
              {busyId === 'manage' ? 'Opening…' : 'Manage plan (update card or cancel)'}
            </button>
          )}
        </section>
      )}

      <h2 className="mt-8 text-xl font-semibold">Monthly plans</h2>
      <p className="text-sm text-gray-600">
        Credits are added every month and expire at the end of that month. Paid by card, in US dollars. Cancel any
        time.
      </p>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        {PLANS.map((p) => (
          <div key={p.id} className="rounded border p-4">
            <div className="text-lg font-bold">{p.name}</div>
            <div className="text-2xl font-bold">
              ${p.priceUsd}
              <span className="text-sm font-normal text-gray-500"> / month</span>
            </div>
            <div className="mt-1 text-sm">{p.credits} credits a month</div>
            <div className="text-xs text-gray-500">About {videos(p.credits)} short videos</div>
            <button
              className="mt-3 w-full rounded bg-blue-600 px-3 py-2 font-semibold text-white disabled:opacity-50"
              disabled={busyId !== '' || !status?.plansAvailable || Boolean(sub && sub.status !== 'cancelled')}
              onClick={() => void buy(p.id)}
            >
              {busyId === p.id ? 'Opening payment…' : 'Subscribe'}
            </button>
          </div>
        ))}
      </div>
      {status && !status.plansAvailable && (
        <p className="mt-2 text-sm text-gray-500">Monthly plans are being set up. Credit packs are available now.</p>
      )}

      <h2 className="mt-8 text-xl font-semibold">Extra credit packs</h2>
      <p className="text-sm text-gray-600">One-off purchases. Pack credits last {PACK_VALID_DAYS / 365} year.</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        {PACKS.map((p) => (
          <div key={p.id} className="rounded border p-4">
            <div className="text-lg font-bold">{p.name}</div>
            <div className="text-2xl font-bold">${p.priceUsd}</div>
            <div className="mt-1 text-sm">{p.credits} credits</div>
            <div className="text-xs text-gray-500">About {videos(p.credits)} short videos</div>
            <button
              className="mt-3 w-full rounded bg-green-600 px-3 py-2 font-semibold text-white disabled:opacity-50"
              disabled={busyId !== ''}
              onClick={() => void buy(p.id)}
            >
              {busyId === p.id ? 'Opening payment…' : 'Buy'}
            </button>
          </div>
        ))}
      </div>
      <p className="mt-6 text-xs text-gray-500">
        Payments are handled by Paystack. We never see or store your card details.
      </p>
    </main>
  );
}
