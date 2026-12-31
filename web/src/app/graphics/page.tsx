// 20a graphics page.tsx
'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {COST} from '@/lib/pricing';
import {PRESETS, PURPOSES, type PresetId} from '@/lib/graphics';

type Product = {id: string; name: string};
type Item = {id: string; title: string; preset: PresetId; updated_at: string};

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export default function GraphicsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [productId, setProductId] = useState('');
  const [list, setList] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({preset: 'youtube-thumbnail' as PresetId, purpose: 'promo', brief: '', withBackground: false, useScreenshot: true});

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/products');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not load your products.');
        const ps = data.products as Product[];
        setProducts(ps);
        const wanted = new URLSearchParams(window.location.search).get('product');
        setProductId(ps.find((p) => p.id === wanted)?.id ?? ps[0]?.id ?? '');
      } catch (e) {
        setError(message(e));
      }
    })();
  }, []);

  useEffect(() => {
    if (!productId) return;
    void (async () => {
      const res = await fetch(`/api/graphics?productId=${productId}`);
      const data = await res.json().catch(() => ({}));
      setList((data.graphics as Item[]) ?? []);
    })();
  }, [productId]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/graphics', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({productId, ...form}),
      });
      const data = await res.json().catch(() => ({}));
      window.dispatchEvent(new Event('credits-changed'));
      if (!res.ok) throw new Error(data.error || 'Could not make the graphic.');
      router.push(`/graphics/${data.id}`);
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  if (!products) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  if (products.length === 0) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Marketing graphics</h1>
        <p className="mt-2 text-gray-600">Add a product first.</p>
        <a href="/products" className="mt-4 inline-block rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Add a product</a>
      </main>
    );
  }
  const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';
  const cost = COST.graphic + (form.withBackground ? COST.graphicBackground : 0);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Marketing graphics</h1>
      <p className="mt-1 text-gray-600">YouTube thumbnails, social posts, banners, carousel slides and posters. The AI writes the words and lays it out; you can change everything.</p>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={create} className="mt-6 space-y-3 rounded-lg border border-gray-200 p-4">
        <label className="block text-sm">
          Product
          <select className={input} value={productId} onChange={(e) => setProductId(e.target.value)}>
            {products.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            What do you need?
            <select className={input} value={form.preset} onChange={(e) => setForm({...form, preset: e.target.value as PresetId})}>
              {(Object.keys(PRESETS) as PresetId[]).map((k) => (<option key={k} value={k}>{PRESETS[k].label} ({PRESETS[k].width}×{PRESETS[k].height})</option>))}
            </select>
          </label>
          <label className="block text-sm">
            What is it for?
            <select className={input} value={form.purpose} onChange={(e) => setForm({...form, purpose: e.target.value})}>
              {PURPOSES.map((p) => (<option key={p.id} value={p.id}>{p.label}</option>))}
            </select>
          </label>
        </div>
        <label className="block text-sm">
          What do you want to say? (optional)
          <textarea className={input} rows={2} maxLength={500} placeholder="For example: send invoices in 30 seconds." value={form.brief} onChange={(e) => setForm({...form, brief: e.target.value})} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.useScreenshot} onChange={(e) => setForm({...form, useScreenshot: e.target.checked})} />
          Use a screenshot or photo of the product, if I have uploaded one
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.withBackground} onChange={(e) => setForm({...form, withBackground: e.target.checked})} />
          Draw a background picture with AI (+{COST.graphicBackground} credits)
        </label>
        <p className="text-xs text-gray-500">Your logo and brand colours from the product page are used automatically.</p>
        <button disabled={busy || !productId} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? 'Designing… (up to a minute)' : `Make the graphic (${cost} credits)`}
        </button>
      </form>

      <h2 className="mt-8 text-lg font-semibold">Your graphics for this product</h2>
      <ul className="mt-3 space-y-2">
        {list.length === 0 && <li className="text-sm text-gray-500">None yet.</li>}
        {list.map((g) => (
          <li key={g.id}>
            <a href={`/graphics/${g.id}`} className="block rounded-lg border border-gray-200 p-3 hover:border-gray-400">
              <div className="font-medium">{g.title}</div>
              <div className="text-xs text-gray-500">{PRESETS[g.preset]?.label ?? g.preset}</div>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
