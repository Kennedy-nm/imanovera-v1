// 22a dashboard page.tsx
'use client';
import {useEffect, useState} from 'react';
import {CATEGORIES} from '@/lib/products';

type Item = {id: string; name: string; category: string; description: string; analysis_at: string | null; updated_at: string};

const catLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? 'Something else';

export default function Dashboard() {
  const [products, setProducts] = useState<Item[] | null>(null);
  const [error, setError] = useState('');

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

  const first = products?.[0];
  const next = !products
    ? null
    : products.length === 0
      ? {text: 'Start by telling us about your product. It takes about two minutes.', href: '/products', cta: 'Add your first product'}
      : products.some((p) => !p.analysis_at)
        ? {
            text: `Let the AI study “${products.find((p) => !p.analysis_at)!.name}” so it can suggest the best marketing videos.`,
            href: `/products/${products.find((p) => !p.analysis_at)!.id}`,
            cta: 'Analyse my product',
          }
        : {text: `“${first!.name}” is ready. Make a video in the Content Studio.`, href: '/studio', cta: 'Open the studio'};

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">Welcome back</h1>
      <p className="mt-1 text-gray-600">Turn your digital product into marketing videos, step by step.</p>
      {error && <p className="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {next && (
        <section className="mt-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
          <h2 className="font-semibold">Your next step</h2>
          <p className="mt-1 text-sm text-gray-700">{next.text}</p>
          <a href={next.href} className="mt-3 inline-block rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">
            {next.cta}
          </a>
        </section>
      )}

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">My products</h2>
          <a href="/products" className="text-sm text-blue-700 underline">
            See all
          </a>
        </div>
        {!products && !error && <p className="mt-2 text-sm text-gray-500">Loading…</p>}
        {products && products.length === 0 && <p className="mt-2 text-sm text-gray-500">No products yet.</p>}
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {(products ?? []).slice(0, 6).map((p) => (
            <li key={p.id}>
              <a href={`/products/${p.id}`} className="block rounded-lg border border-gray-200 p-4 hover:border-gray-400">
                <div className="font-semibold">{p.name}</div>
                <div className="text-xs text-gray-500">{catLabel(p.category)}</div>
                <p className="mt-1 line-clamp-2 text-sm text-gray-600">{p.description || 'No description yet.'}</p>
                <div className="mt-2 text-xs text-gray-500">{p.analysis_at ? 'Analysed by AI' : 'Not analysed yet'}</div>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Make something</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <a href="/studio" className="rounded-lg border border-gray-200 p-4 hover:border-gray-400">
            <div className="font-semibold">Content Studio</div>
            <p className="mt-1 text-sm text-gray-600">Product videos, explainers, lessons and stories, in widescreen or vertical.</p>
          </a>
          <a href="/scripts" className="rounded-lg border border-gray-200 p-4 hover:border-gray-400">
            <div className="font-semibold">Scripts and storyboards</div>
            <p className="mt-1 text-sm text-gray-600">Let the AI write your video script, then edit, approve and turn it into scenes.</p>
          </a>
          <a href="/walkthroughs" className="rounded-lg border border-gray-200 p-4 hover:border-gray-400">
            <div className="font-semibold">Product walkthroughs</div>
            <p className="mt-1 text-sm text-gray-600">Turn screenshots of your software into a step-by-step demo video with highlights and narration.</p>
          </a>
          <a href="/graphics" className="rounded-lg border border-gray-200 p-4 hover:border-gray-400">
            <div className="font-semibold">Marketing graphics</div>
            <p className="mt-1 text-sm text-gray-600">YouTube thumbnails, social posts, banners and posters with your brand and words.</p>
          </a>
          <a href="/social" className="rounded-lg border border-gray-200 p-4 hover:border-gray-400">
            <div className="font-semibold">Social media posts</div>
            <p className="mt-1 text-sm text-gray-600">Titles, descriptions and hashtags for each platform, with a download pack.</p>
          </a>
          <a href="/campaigns" className="rounded-lg border border-gray-200 p-4 hover:border-gray-400">
            <div className="font-semibold">Marketing campaigns</div>
            <p className="mt-1 text-sm text-gray-600">Plan a content calendar and tick off what you have made and posted.</p>
          </a>
          <a href="/billing" className="rounded-lg border border-gray-200 p-4 hover:border-gray-400">
            <div className="font-semibold">Billing and credits</div>
            <p className="mt-1 text-sm text-gray-600">See your balance, buy credits or choose a monthly plan.</p>
          </a>
        </div>
      </section>
    </main>
  );
}
