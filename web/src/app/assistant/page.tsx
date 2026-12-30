// 16a assistant page.tsx
'use client';
import {useCallback, useEffect, useRef, useState} from 'react';
import {COST} from '@/lib/pricing';
import type {MessageRow, RecommendationRow, StrategyT} from '@/lib/marketing';

type Product = {id: string; name: string};
type Tab = 'chat' | 'videos' | 'strategy';

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

const STARTERS = [
  'How should I introduce my product?',
  'What videos should I create first?',
  'What should I post on YouTube?',
  'How can I attract my first customers?',
];

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  window.dispatchEvent(new Event('credits-changed'));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data as T;
}

export default function AssistantPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [productId, setProductId] = useState('');
  const [tab, setTab] = useState<Tab>('chat');
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [recs, setRecs] = useState<RecommendationRow[]>([]);
  const [strategy, setStrategy] = useState<StrategyT | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/products');
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not load your products.');
        const list = data.products as Product[];
        setProducts(list);
        const wanted = new URLSearchParams(window.location.search).get('product');
        setProductId(list.find((p) => p.id === wanted)?.id ?? list[0]?.id ?? '');
      } catch (e) {
        setError(message(e));
      }
    })();
  }, []);

  const load = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/assistant/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load.');
      setMessages(data.messages as MessageRow[]);
      setRecs(data.recommendations as RecommendationRow[]);
      setStrategy(data.strategy as StrategyT | null);
    } catch (e) {
      setError(message(e));
    }
  }, []);

  useEffect(() => {
    setError('');
    void load(productId);
  }, [productId, load]);

  useEffect(() => {
    bottom.current?.scrollIntoView({block: 'end'});
  }, [messages, busy]);

  async function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setBusy('chat');
    setError('');
    setInput('');
    const temp: MessageRow = {id: `tmp-${Date.now()}`, role: 'user', content: t, created_at: new Date().toISOString()};
    setMessages((m) => [...m, temp]);
    try {
      const r = await post<{reply: string}>('/api/assistant/chat', {productId, message: t});
      setMessages((m) => [...m, {id: `a-${Date.now()}`, role: 'assistant', content: r.reply, created_at: new Date().toISOString()}]);
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== temp.id));
      setInput(t);
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  async function makeRecs() {
    setBusy('recs');
    setError('');
    try {
      const r = await post<{recommendations: RecommendationRow[]}>(`/api/products/${productId}/recommend`);
      setRecs(r.recommendations);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  async function makeStrategy() {
    setBusy('strategy');
    setError('');
    try {
      const r = await post<{strategy: StrategyT}>(`/api/products/${productId}/strategy`);
      setStrategy(r.strategy);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  async function mark(id: string, status: 'saved' | 'dismissed') {
    const res = await fetch(`/api/recommendations/${id}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({status}),
    });
    if (!res.ok) return setError('Could not save that.');
    setRecs((r) => (status === 'dismissed' ? r.filter((x) => x.id !== id) : r.map((x) => (x.id === id ? {...x, status} : x))));
  }

  async function clearChat() {
    if (!confirm('Clear this conversation?')) return;
    await fetch(`/api/assistant/${productId}`, {method: 'DELETE'});
    setMessages([]);
  }

  if (!products) {
    return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  }
  if (products.length === 0) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">AI Marketing Assistant</h1>
        <p className="mt-2 text-gray-600">Add a product first, so the assistant knows what you are selling.</p>
        <a href="/products" className="mt-4 inline-block rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">
          Add a product
        </a>
      </main>
    );
  }

  const tabBtn = (t: Tab, text: string) => (
    <button
      onClick={() => setTab(t)}
      className={`rounded px-3 py-1.5 text-sm ${tab === t ? 'bg-gray-900 text-white' : 'border border-gray-300 text-gray-700'}`}
    >
      {text}
    </button>
  );
  const list = (items: string[]) => (
    <ul className="list-disc pl-5">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">AI Marketing Assistant</h1>
      <label className="mt-3 block text-sm">
        Product
        <select
          className="ml-2 rounded border border-gray-300 px-2 py-1"
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
        >
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-4 flex gap-2">
        {tabBtn('chat', 'Ask the assistant')}
        {tabBtn('videos', 'Videos to make')}
        {tabBtn('strategy', 'Marketing strategy')}
      </div>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {tab === 'chat' && (
        <section className="mt-4">
          <div className="min-h-64 space-y-3 rounded-lg border border-gray-200 p-4">
            {messages.length === 0 && (
              <div>
                <p className="text-sm text-gray-600">Ask anything about marketing this product. Each question costs {COST.assistantMessage} credit.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {STARTERS.map((s) => (
                    <button key={s} onClick={() => void send(s)} className="rounded border border-gray-300 px-3 py-1.5 text-left text-sm hover:bg-gray-50">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={m.role === 'user' ? 'text-right' : ''}>
                <div
                  className={`inline-block max-w-[90%] whitespace-pre-wrap rounded-lg px-3 py-2 text-left text-sm ${
                    m.role === 'user' ? 'bg-blue-700 text-white' : 'bg-gray-100'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {busy === 'chat' && <p className="text-sm text-gray-500">Thinking…</p>}
            <div ref={bottom} />
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <input
              className="flex-1 rounded border border-gray-300 px-3 py-2 text-sm"
              placeholder="Type your question…"
              maxLength={2000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button disabled={busy !== '' || !input.trim()} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              Send
            </button>
          </form>
          {messages.length > 0 && (
            <button onClick={() => void clearChat()} className="mt-2 text-xs text-gray-500 underline">
              Clear conversation
            </button>
          )}
        </section>
      )}

      {tab === 'videos' && (
        <section className="mt-4">
          <p className="text-sm text-gray-600">
            The AI suggests marketing videos for this product. A new list costs {COST.recommendations} credits. Save the ones you like; saved videos are
            remembered by the assistant.
          </p>
          <button onClick={() => void makeRecs()} disabled={busy !== ''} className="mt-3 rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy === 'recs' ? 'Thinking…' : recs.length ? 'Suggest new ideas' : 'Suggest videos'}
          </button>
          <ul className="mt-4 space-y-3">
            {recs.map((r) => (
              <li key={r.id} className={`rounded-lg border p-4 text-sm ${r.status === 'saved' ? 'border-green-400 bg-green-50' : 'border-gray-200'}`}>
                <div className="font-semibold">{r.title}</div>
                <div className="text-xs text-gray-500">
                  {r.format}
                  {r.duration_sec ? ` · about ${r.duration_sec} seconds` : ''}
                </div>
                <p className="mt-2">{r.purpose}</p>
                <dl className="mt-2 space-y-1 text-gray-700">
                  <div><dt className="inline font-medium">For: </dt><dd className="inline">{r.audience}</dd></div>
                  <div><dt className="inline font-medium">Key message: </dt><dd className="inline">{r.key_message}</dd></div>
                  <div><dt className="inline font-medium">Call to action: </dt><dd className="inline">{r.call_to_action}</dd></div>
                  <div><dt className="inline font-medium">Why: </dt><dd className="inline">{r.reason}</dd></div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-3">
                  {r.status !== 'saved' && (
                    <button onClick={() => void mark(r.id, 'saved')} className="rounded border border-gray-400 px-3 py-1">
                      Save
                    </button>
                  )}
                  <a href={`/scripts?product=${productId}&rec=${r.id}`} className="rounded bg-gray-900 px-3 py-1 text-white">
                    Write the script
                  </a>
                  <button onClick={() => void mark(r.id, 'dismissed')} className="text-gray-500 underline">
                    Not for me
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'strategy' && (
        <section className="mt-4">
          <p className="text-sm text-gray-600">A simple plan for how to market this product. Costs {COST.strategy} credits.</p>
          <button onClick={() => void makeStrategy()} disabled={busy !== ''} className="mt-3 rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy === 'strategy' ? 'Writing…' : strategy ? 'Write a new strategy' : 'Write my strategy'}
          </button>
          {strategy && (
            <div className="mt-4 space-y-4 text-sm">
              <div><h3 className="font-semibold">Positioning</h3><p>{strategy.positioning}</p></div>
              <div><h3 className="font-semibold">Who to aim at</h3><p>{strategy.audience}</p></div>
              <div><h3 className="font-semibold">Customer problems</h3>{list(strategy.customerProblems)}</div>
              <div><h3 className="font-semibold">Main selling points</h3>{list(strategy.sellingPoints)}</div>
              <div>
                <h3 className="font-semibold">Where to share</h3>
                <ul className="list-disc pl-5">
                  {strategy.channels.map((c, i) => (
                    <li key={i}><span className="font-medium">{c.name}:</span> {c.why}</li>
                  ))}
                </ul>
              </div>
              <div><h3 className="font-semibold">Content to make</h3>{list(strategy.contentTypes)}</div>
              <div><h3 className="font-semibold">How often</h3><p>{strategy.frequency}</p></div>
              <div><h3 className="font-semibold">Calls to action</h3>{list(strategy.callsToAction)}</div>
              {strategy.notes.length > 0 && (
                <div className="rounded bg-amber-50 p-3"><h3 className="font-semibold">Please check</h3>{list(strategy.notes)}</div>
              )}
              <p className="text-xs text-gray-500">This is guidance, not a promise of views or sales.</p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
