// 17a scripts page.tsx
'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {COST} from '@/lib/pricing';
import {PLATFORMS, TONES} from '@/lib/scripts';
import {FORMATS} from '@/lib/format';

type Product = {id: string; name: string};
type Item = {id: string; product_id: string; title: string; format: string; script_status: string; storyboard_status: string; updated_at: string};
type Rec = {id: string; title: string; purpose: string; status: string};

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const stage = (s: Item) =>
  s.storyboard_status === 'approved' ? 'Storyboard approved' : s.storyboard_status === 'draft' ? 'Storyboard draft' : s.script_status === 'approved' ? 'Script approved' : 'Script draft';

export default function ScriptsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [productId, setProductId] = useState('');
  const [recs, setRecs] = useState<Rec[]>([]);
  const [scripts, setScripts] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recId, setRecId] = useState('');
  const [form, setForm] = useState({title: '', objective: '', format: 'landscape', tone: 'friendly', platform: 'youtube', language: 'English', targetSeconds: 60});

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/products');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not load your products.');
        const list = data.products as Product[];
        setProducts(list);
        const q = new URLSearchParams(window.location.search);
        setProductId(list.find((p) => p.id === q.get('product'))?.id ?? list[0]?.id ?? '');
        setRecId(q.get('rec') ?? '');
      } catch (e) {
        setError(message(e));
      }
    })();
  }, []);

  useEffect(() => {
    if (!productId) return;
    void (async () => {
      const [a, b] = await Promise.all([fetch(`/api/assistant/${productId}`), fetch(`/api/scripts?productId=${productId}`)]);
      const da = await a.json().catch(() => ({}));
      const db = await b.json().catch(() => ({}));
      const list = ((da.recommendations as Rec[]) ?? []).filter((r) => r.status !== 'dismissed');
      setRecs(list);
      setScripts((db.scripts as Item[]) ?? []);
      setRecId((cur) => {
        const keep = list.find((r) => r.id === cur);
        if (keep) setForm((f) => ({...f, title: f.title || keep.title, objective: f.objective || keep.purpose}));
        return keep ? cur : '';
      });
    })();
  }, [productId]);

  function pickRec(id: string) {
    setRecId(id);
    const r = recs.find((x) => x.id === id);
    if (r) setForm((f) => ({...f, title: r.title, objective: r.purpose}));
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/scripts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({productId, recommendationId: recId || undefined, ...form, title: form.title || undefined}),
      });
      const data = await res.json().catch(() => ({}));
      window.dispatchEvent(new Event('credits-changed'));
      if (!res.ok) throw new Error(data.error || 'Could not write the script.');
      router.push(`/scripts/${data.id}`);
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  if (!products) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  if (products.length === 0) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Scripts and storyboards</h1>
        <p className="mt-2 text-gray-600">Add a product first.</p>
        <a href="/products" className="mt-4 inline-block rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Add a product</a>
      </main>
    );
  }
  const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Scripts and storyboards</h1>
      <p className="mt-1 text-gray-600">The AI writes the words. You edit and approve them, then turn them into scenes for the video studio.</p>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={create} className="mt-6 space-y-3 rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold">Write a new script</h2>
        <label className="block text-sm">
          Product
          <select className={input} value={productId} onChange={(e) => setProductId(e.target.value)}>
            {products.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </select>
        </label>
        {recs.length > 0 && (
          <label className="block text-sm">
            Start from a video idea (optional)
            <select className={input} value={recId} onChange={(e) => pickRec(e.target.value)}>
              <option value="">No, I will describe it</option>
              {recs.map((r) => (<option key={r.id} value={r.id}>{r.title}</option>))}
            </select>
          </label>
        )}
        <label className="block text-sm">
          Title (optional)
          <input className={input} maxLength={120} value={form.title} onChange={(e) => setForm({...form, title: e.target.value})} />
        </label>
        <label className="block text-sm">
          What should this video do?
          <textarea className={input} rows={3} maxLength={500} placeholder="For example: show new visitors how to create their first invoice." value={form.objective} onChange={(e) => setForm({...form, objective: e.target.value})} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            Video shape
            <select className={input} value={form.format} onChange={(e) => setForm({...form, format: e.target.value})}>
              <option value="landscape">Widescreen (YouTube)</option>
              <option value="portrait">Vertical (Shorts, TikTok, Reels)</option>
              <option value="square">Square (Instagram and Facebook feed)</option>
            </select>
          </label>
          <label className="block text-sm">
            Length
            <select className={input} value={form.targetSeconds} onChange={(e) => setForm({...form, targetSeconds: Number(e.target.value)})}>
              {[30, 45, 60, 90, 120, 180].map((s) => (<option key={s} value={s}>About {s} seconds</option>))}
            </select>
          </label>
          <label className="block text-sm">
            Tone
            <select className={input} value={form.tone} onChange={(e) => setForm({...form, tone: e.target.value})}>
              {TONES.map((t) => (<option key={t.id} value={t.id}>{t.label}</option>))}
            </select>
          </label>
          <label className="block text-sm">
            Where will you post it?
            <select className={input} value={form.platform} onChange={(e) => setForm({...form, platform: e.target.value})}>
              {PLATFORMS.map((t) => (<option key={t.id} value={t.id}>{t.label}</option>))}
            </select>
          </label>
        </div>
        <label className="block text-sm">
          Language
          <input className={input} maxLength={30} value={form.language} onChange={(e) => setForm({...form, language: e.target.value})} />
        </label>
        <button disabled={busy || !productId} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? 'Writing… (up to a minute)' : `Write the script (${COST.script} credits)`}
        </button>
      </form>

      <h2 className="mt-8 text-lg font-semibold">Your scripts for this product</h2>
      <ul className="mt-3 space-y-2">
        {scripts.length === 0 && <li className="text-sm text-gray-500">None yet.</li>}
        {scripts.map((s) => (
          <li key={s.id}>
            <a href={`/scripts/${s.id}`} className="block rounded-lg border border-gray-200 p-3 hover:border-gray-400">
              <div className="font-medium">{s.title}</div>
              <div className="text-xs text-gray-500">{FORMATS[s.format as keyof typeof FORMATS]?.label ?? 'Widescreen'} · {stage(s)}</div>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
