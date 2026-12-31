// 22a campaign detail page.tsx
'use client';
import {useCallback, useEffect, useState, Suspense} from 'react';
import {useParams, useRouter} from 'next/navigation';
import {KINDS, type CampaignRow, type ItemRow, type KindId} from '@/lib/campaigns';

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'});

async function api<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : {'Content-Type': 'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data as T;
}

function toolLink(kind: KindId, productId: string): {href: string; label: string} | null {
  if (kind === 'video') return {href: '/scripts', label: 'Open scripts'};
  if (kind === 'graphic') return {href: `/graphics?product=${productId}`, label: 'Make graphic'};
  if (kind === 'social') return {href: `/social?product=${productId}`, label: 'Write posts'};
  return null;
}

function CampaignPageInner() {
  const {id} = useParams<{id: string}>();
  const router = useRouter();
  const [camp, setCamp] = useState<CampaignRow | null>(null);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [error, setError] = useState('');
  const [add, setAdd] = useState({kind: 'social' as KindId, title: '', plannedDate: '', platform: ''});

  const load = useCallback(async () => {
    try {
      const d = await api<{campaign: CampaignRow; items: ItemRow[]}>(`/api/campaigns/${id}`);
      setCamp(d.campaign);
      setItems(d.items);
      setName(d.campaign.name);
      setGoal(d.campaign.goal);
      setAdd((a) => ({...a, plannedDate: a.plannedDate || d.campaign.start_date}));
    } catch (e) {
      setError(message(e));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(fn: () => Promise<unknown>) {
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(message(e));
    }
  }

  if (!camp) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  const done = items.filter((i) => i.done).length;
  const byDate = new Map<string, ItemRow[]>();
  for (const i of items) byDate.set(i.planned_date, [...(byDate.get(i.planned_date) ?? []), i]);
  const dates = [...byDate.keys()].sort();

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <a href="/campaigns" className="text-sm text-blue-700 underline">All campaigns</a>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="mt-3 space-y-2 text-sm">
        <label className="block">Name<input className={input} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block">Goal<textarea className={input} rows={2} maxLength={500} value={goal} onChange={(e) => setGoal(e.target.value)} /></label>
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={name === camp.name && goal === camp.goal} onClick={() => void run(() => api(`/api/campaigns/${id}`, 'PATCH', {name, goal}))} className="rounded bg-gray-900 px-3 py-1.5 text-white disabled:opacity-40">Save</button>
          <label>Status{' '}
            <select className="rounded border p-1" value={camp.status} onChange={(e) => void run(() => api(`/api/campaigns/${id}`, 'PATCH', {status: e.target.value}))}>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
            </select>
          </label>
          <span className="text-gray-600">{dayLabel(camp.start_date)} to {dayLabel(camp.end_date)} · {done} of {items.length} done</span>
        </div>
      </div>

      <h2 className="mt-6 text-lg font-semibold">Calendar</h2>
      {dates.length === 0 && <p className="mt-2 text-sm text-gray-500">Nothing planned yet. Add the first item below.</p>}
      <div className="mt-3 space-y-4">
        {dates.map((d) => (
          <section key={d}>
            <h3 className="text-sm font-semibold text-gray-700">{dayLabel(d)}</h3>
            <ul className="mt-1 space-y-2">
              {byDate.get(d)!.map((i) => {
                const link = toolLink(i.kind, camp.product_id);
                return (
                  <li key={i.id} className="rounded-lg border border-gray-200 p-3 text-sm">
                    <div className="flex items-start gap-2">
                      <input type="checkbox" className="mt-1" checked={i.done} onChange={(e) => void run(() => api(`/api/campaigns/${id}/items/${i.id}`, 'PATCH', {done: e.target.checked}))} />
                      <div className="min-w-0 flex-1">
                        <div className={i.done ? 'text-gray-400 line-through' : 'font-medium'}>{KINDS[i.kind]}{i.platform ? ` · ${i.platform}` : ''}: {i.title}</div>
                        {i.notes && <p className="mt-0.5 text-gray-600">{i.notes}</p>}
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                          <input type="date" className="rounded border px-1 py-0.5" value={i.planned_date} onChange={(e) => e.target.value && void run(() => api(`/api/campaigns/${id}/items/${i.id}`, 'PATCH', {plannedDate: e.target.value}))} />
                          {link && <a className="text-blue-700 underline" href={link.href}>{link.label}</a>}
                          <button className="text-red-700 underline" onClick={() => void run(() => api(`/api/campaigns/${id}/items/${i.id}`, 'DELETE'))}>Remove</button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <form
        className="mt-6 space-y-2 rounded-lg border border-gray-200 p-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await api(`/api/campaigns/${id}/items`, 'POST', {kind: add.kind, title: add.title, plannedDate: add.plannedDate, platform: add.platform});
            setAdd((a) => ({...a, title: ''}));
          });
        }}
      >
        <h2 className="font-semibold">Add an item</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <select className={input} value={add.kind} onChange={(e) => setAdd({...add, kind: e.target.value as KindId})}>
            {(Object.keys(KINDS) as KindId[]).map((k) => (<option key={k} value={k}>{KINDS[k]}</option>))}
          </select>
          <input className={input} placeholder="Platform (optional)" maxLength={40} value={add.platform} onChange={(e) => setAdd({...add, platform: e.target.value})} />
          <input type="date" className={input} required value={add.plannedDate} onChange={(e) => setAdd({...add, plannedDate: e.target.value})} />
        </div>
        <input className={input} required maxLength={150} placeholder="What to make or do" value={add.title} onChange={(e) => setAdd({...add, title: e.target.value})} />
        <button className="rounded bg-blue-700 px-4 py-2 font-semibold text-white">Add</button>
      </form>

      <button
        className="mt-8 text-sm text-red-700 underline"
        onClick={async () => {
          if (!confirm('Delete this campaign and its calendar? Your videos, graphics and posts are not deleted.')) return;
          try {
            await api(`/api/campaigns/${id}`, 'DELETE');
            router.push('/campaigns');
          } catch (e) {
            setError(message(e));
          }
        }}
      >
        Delete this campaign
      </button>
    </main>
  );
}

// SuspenseWrap: Next needs a Suspense around pages that read the address (useParams).
export default function CampaignPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">Loading…</main>}>
      <CampaignPageInner />
    </Suspense>
  );
}
