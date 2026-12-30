// 14a products page.tsx
'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {CATEGORIES} from '@/lib/products';

type Item = {id: string; name: string; category: string; description: string; analysis_at: string | null; updated_at: string};

const catLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? 'Something else';

export default function ProductsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({name: '', category: 'saas', description: '', websiteUrl: ''});

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/products');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not load your products.');
        setProducts(data.products as Item[]);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong.');
      }
    })();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save the product.');
      router.push(`/products/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setBusy(false);
    }
  }

  const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">My products</h1>
      <p className="mt-1 text-gray-600">Tell us about each product once. Every video and graphic can then use it.</p>
      {error && <p className="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={create} className="mt-6 space-y-3 rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold">Add a product</h2>
        <label className="block text-sm">
          Product name
          <input className={input} required maxLength={100} value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} />
        </label>
        <label className="block text-sm">
          What kind of product is it?
          <select className={input} value={form.category} onChange={(e) => setForm({...form, category: e.target.value})}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Explain it in your own words
          <textarea
            className={input}
            rows={4}
            maxLength={4000}
            placeholder="What it does, who it is for and why people need it."
            value={form.description}
            onChange={(e) => setForm({...form, description: e.target.value})}
          />
        </label>
        <label className="block text-sm">
          Website (optional)
          <input
            className={input}
            type="url"
            placeholder="https://"
            value={form.websiteUrl}
            onChange={(e) => setForm({...form, websiteUrl: e.target.value})}
          />
        </label>
        <button disabled={busy} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? 'Saving…' : 'Save and continue'}
        </button>
      </form>

      <ul className="mt-8 space-y-3">
        {!products && !error && <li className="text-sm text-gray-500">Loading…</li>}
        {(products ?? []).map((p) => (
          <li key={p.id}>
            <a href={`/products/${p.id}`} className="block rounded-lg border border-gray-200 p-4 hover:border-gray-400">
              <div className="font-semibold">{p.name}</div>
              <div className="text-xs text-gray-500">
                {catLabel(p.category)} · {p.analysis_at ? 'Analysed by AI' : 'Not analysed yet'}
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-gray-600">{p.description || 'No description yet.'}</p>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
