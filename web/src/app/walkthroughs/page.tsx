// 19a walkthroughs page.tsx
'use client';
import {useCallback, useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {COST} from '@/lib/pricing';
import {TONES} from '@/lib/scripts';
import {FORMATS} from '@/lib/format';
import {MAX_SHOTS} from '@/lib/walkthroughs';

type Product = {id: string; name: string};
type Asset = {id: string; kind: string; fileName: string; url: string};
type Item = {id: string; title: string; format: string; updated_at: string};

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export default function WalkthroughsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [productId, setProductId] = useState('');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [list, setList] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({goal: '', format: 'landscape', tone: 'friendly', language: 'English'});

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

  const loadProduct = useCallback(async (id: string) => {
    if (!id) return;
    const [a, b] = await Promise.all([fetch(`/api/products/${id}`), fetch(`/api/walkthroughs?productId=${id}`)]);
    const da = await a.json().catch(() => ({}));
    const db = await b.json().catch(() => ({}));
    const shots = ((da.assets as Asset[]) ?? []).filter((x) => x.kind === 'screenshot' || x.kind === 'photo');
    setAssets(shots);
    setChosen((c) => c.filter((x) => shots.some((s) => s.id === x)));
    setList((db.walkthroughs as Item[]) ?? []);
  }, []);

  useEffect(() => {
    setChosen([]);
    void loadProduct(productId);
  }, [productId, loadProduct]);

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy('upload');
    setError('');
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('kind', 'screenshot');
        const res = await fetch(`/api/products/${productId}/assets`, {method: 'POST', body: fd});
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'The upload failed.');
      }
      await loadProduct(productId);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  const toggle = (id: string) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= MAX_SHOTS ? c : [...c, id]));
  const move = (i: number, d: number) =>
    setChosen((c) => {
      const j = i + d;
      if (j < 0 || j >= c.length) return c;
      const n = [...c];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy('create');
    setError('');
    try {
      const res = await fetch('/api/walkthroughs', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({productId, assetIds: chosen, ...form}),
      });
      const data = await res.json().catch(() => ({}));
      window.dispatchEvent(new Event('credits-changed'));
      if (!res.ok) throw new Error(data.error || 'Could not make the walkthrough.');
      router.push(`/walkthroughs/${data.id}`);
    } catch (err) {
      setError(message(err));
      setBusy('');
    }
  }

  if (!products) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  if (products.length === 0) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Product walkthroughs</h1>
        <p className="mt-2 text-gray-600">Add a product first.</p>
        <a href="/products" className="mt-4 inline-block rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Add a product</a>
      </main>
    );
  }
  const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';
  const cost = COST.walkthroughBase + COST.walkthroughPerShot * chosen.length;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Product walkthroughs</h1>
      <p className="mt-1 text-gray-600">Show how your software works. Choose screenshots in the order people should see them, and the AI writes the steps and points at the right parts of each screen.</p>
      <a href={`/walkthroughs/recording${productId ? `?product=${productId}` : ''}`} className="mt-3 inline-block rounded border border-blue-700 px-3 py-1.5 text-sm font-semibold text-blue-700">
        Or make one from a screen recording
      </a>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={create} className="mt-6 space-y-3 rounded-lg border border-gray-200 p-4">
        <label className="block text-sm">
          Product
          <select className={input} value={productId} onChange={(e) => setProductId(e.target.value)}>
            {products.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </select>
        </label>

        <div>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">1. Choose screenshots (up to {MAX_SHOTS})</h2>
            <label className="cursor-pointer rounded border border-gray-300 px-3 py-1 text-sm">
              {busy === 'upload' ? 'Uploading…' : 'Upload screenshots'}
              <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" disabled={busy !== ''} onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
            </label>
          </div>
          <p className="mt-1 text-xs text-gray-500">Hide passwords and private customer data before you take a screenshot. PNG, JPG or WebP, up to 5 MB each.</p>
          {assets.length === 0 && <p className="mt-2 text-sm text-gray-500">No screenshots yet. Upload some.</p>}
          <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {assets.map((a) => {
              const n = chosen.indexOf(a.id);
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => toggle(a.id)} className={`relative block w-full overflow-hidden rounded border-2 ${n >= 0 ? 'border-blue-600' : 'border-gray-200'}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.url} alt={a.fileName} className="h-20 w-full object-cover" />
                    {n >= 0 && <span className="absolute left-1 top-1 rounded-full bg-blue-600 px-2 text-xs font-bold text-white">{n + 1}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {chosen.length > 1 && (
          <div>
            <h2 className="text-sm font-semibold">Order</h2>
            <ol className="mt-1 space-y-1 text-sm">
              {chosen.map((id, i) => (
                <li key={id} className="flex items-center gap-2">
                  <span className="w-5 text-gray-500">{i + 1}.</span>
                  <span className="flex-1 truncate">{assets.find((a) => a.id === id)?.fileName}</span>
                  <button type="button" className="underline" onClick={() => move(i, -1)} disabled={i === 0}>Up</button>
                  <button type="button" className="underline" onClick={() => move(i, 1)} disabled={i === chosen.length - 1}>Down</button>
                </li>
              ))}
            </ol>
          </div>
        )}

        <label className="block text-sm">
          2. What should the video show? (optional)
          <textarea className={input} rows={2} maxLength={500} placeholder="For example: how a new user creates and sends their first invoice." value={form.goal} onChange={(e) => setForm({...form, goal: e.target.value})} />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm">
            Video shape
            <select className={input} value={form.format} onChange={(e) => setForm({...form, format: e.target.value})}>
              {(['landscape', 'portrait', 'square'] as const).map((f) => (<option key={f} value={f}>{FORMATS[f].label}</option>))}
            </select>
          </label>
          <label className="block text-sm">
            Tone
            <select className={input} value={form.tone} onChange={(e) => setForm({...form, tone: e.target.value})}>
              {TONES.map((t) => (<option key={t.id} value={t.id}>{t.label}</option>))}
            </select>
          </label>
          <label className="block text-sm">
            Language
            <input className={input} maxLength={30} value={form.language} onChange={(e) => setForm({...form, language: e.target.value})} />
          </label>
        </div>
        <button disabled={busy !== '' || chosen.length === 0} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy === 'create' ? 'Studying your screenshots… (up to two minutes)' : chosen.length ? `Make the walkthrough (${cost} credits)` : 'Choose at least one screenshot'}
        </button>
      </form>

      <h2 className="mt-8 text-lg font-semibold">Your walkthroughs for this product</h2>
      <ul className="mt-3 space-y-2">
        {list.length === 0 && <li className="text-sm text-gray-500">None yet.</li>}
        {list.map((w) => (
          <li key={w.id}>
            <a href={`/walkthroughs/${w.id}`} className="block rounded-lg border border-gray-200 p-3 hover:border-gray-400">
              <div className="font-medium">{w.title}</div>
              <div className="text-xs text-gray-500">{FORMATS[w.format as keyof typeof FORMATS]?.label ?? 'Widescreen'}</div>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
