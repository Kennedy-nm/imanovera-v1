// 22a campaigns page.tsx
'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {COST} from '@/lib/pricing';
import {KINDS, type CampaignRow, type ItemRow} from '@/lib/campaigns';

type Product = {id: string; name: string};

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'});

export default function CampaignsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [open, setOpen] = useState<ItemRow[]>([]);
  const [today, setToday] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({productId: '', name: '', goal: '', startDate: '', weeks: 4, withPlan: true});

  useEffect(() => {
    void (async () => {
      try {
        const [p, c] = await Promise.all([fetch('/api/products'), fetch('/api/campaigns')]);
        const pd = await p.json().catch(() => ({}));
        const cd = await c.json().catch(() => ({}));
        if (!p.ok) throw new Error(pd.error || 'Could not load your products.');
        if (!c.ok) throw new Error(cd.error || 'Could not load your campaigns.');
        const ps = pd.products as Product[];
        setProducts(ps);
        setCampaigns(cd.campaigns);
        setOpen(cd.openItems);
        const wanted = new URLSearchParams(window.location.search).get('product');
        setToday(todayISO());
        setForm((f) => ({...f, startDate: todayISO(), productId: ps.find((x) => x.id === wanted)?.id ?? ps[0]?.id ?? ''}));
      } catch (e) {
        setError(message(e));
      }
    })();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/campaigns', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(form)});
      const data = await res.json().catch(() => ({}));
      window.dispatchEvent(new Event('credits-changed'));
      if (!res.ok) throw new Error(data.error || 'Could not create the campaign.');
      router.push(`/campaigns/${data.id}`);
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  if (!products) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  if (products.length === 0) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Marketing campaigns</h1>
        <a href="/products" className="mt-4 inline-block rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Add a product first</a>
      </main>
    );
  }
  const names = new Map(campaigns.map((c) => [c.id, c.name]));
  const upcoming = open.filter((i) => i.planned_date >= today).slice(0, 8);
  const late = open.filter((i) => i.planned_date < today);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Marketing campaigns</h1>
      <p className="mt-1 text-gray-600">Plan what to make and post, week by week. Tick items off as you do them.</p>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {(late.length > 0 || upcoming.length > 0) && (
        <section className="mt-6 rounded-lg border border-gray-200 p-4">
          <h2 className="font-semibold">Coming up</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {late.map((i) => (
              <li key={i.id}><span className="text-red-700">{dayLabel(i.planned_date)} (late)</span> · {KINDS[i.kind]}: {i.title} <a className="text-blue-700 underline" href={`/campaigns/${i.campaign_id}`}>{names.get(i.campaign_id)}</a></li>
            ))}
            {upcoming.map((i) => (
              <li key={i.id}>{dayLabel(i.planned_date)} · {KINDS[i.kind]}: {i.title} <a className="text-blue-700 underline" href={`/campaigns/${i.campaign_id}`}>{names.get(i.campaign_id)}</a></li>
            ))}
          </ul>
        </section>
      )}

      <form onSubmit={create} className="mt-6 space-y-3 rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold">New campaign</h2>
        <label className="block text-sm">
          Product
          <select className={input} value={form.productId} onChange={(e) => setForm({...form, productId: e.target.value})}>
            {products.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </select>
        </label>
        <label className="block text-sm">
          Campaign name
          <input className={input} required minLength={2} maxLength={120} placeholder="For example: January launch" value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} />
        </label>
        <label className="block text-sm">
          Goal (optional)
          <textarea className={input} rows={2} maxLength={500} placeholder="For example: get 50 people to try the free plan" value={form.goal} onChange={(e) => setForm({...form, goal: e.target.value})} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            Starts on
            <input type="date" className={input} required value={form.startDate} onChange={(e) => setForm({...form, startDate: e.target.value})} />
          </label>
          <label className="block text-sm">
            Length
            <select className={input} value={form.weeks} onChange={(e) => setForm({...form, weeks: Number(e.target.value)})}>
              {[1, 2, 3, 4, 6, 8].map((w) => (<option key={w} value={w}>{w} week{w > 1 ? 's' : ''}</option>))}
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.withPlan} onChange={(e) => setForm({...form, withPlan: e.target.checked})} />
          Let the AI draft the calendar ({COST.campaignPlan} credits). You can change everything.
        </label>
        <button disabled={busy || !form.startDate} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? 'Planning… (up to a minute)' : form.withPlan ? `Create and plan (${COST.campaignPlan} credits)` : 'Create (free)'}
        </button>
      </form>

      <h2 className="mt-8 text-lg font-semibold">Your campaigns</h2>
      <ul className="mt-3 space-y-2">
        {campaigns.length === 0 && <li className="text-sm text-gray-500">None yet.</li>}
        {campaigns.map((c) => (
          <li key={c.id}>
            <a href={`/campaigns/${c.id}`} className="block rounded-lg border border-gray-200 p-3 hover:border-gray-400">
              <div className="font-medium">{c.name}</div>
              <div className="text-xs text-gray-500">{dayLabel(c.start_date)} to {dayLabel(c.end_date)} · {c.status}</div>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
