// 19a walkthrough editor page.tsx
'use client';
import {useCallback, useEffect, useState, Suspense} from 'react';
import {useParams, useRouter} from 'next/navigation';
import {FORMATS} from '@/lib/format';
import type {FocusT, StepT, WalkthroughRow} from '@/lib/walkthroughs';

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

async function api<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : {'Content-Type': 'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data as T;
}

const DEFAULT_FOCUS: FocusT = {x: 0.3, y: 0.3, w: 0.4, h: 0.2, label: ''};

function WalkthroughPageInner() {
  const {id} = useParams<{id: string}>();
  const router = useRouter();
  const [row, setRow] = useState<WalkthroughRow | null>(null);
  const [productName, setProductName] = useState('');
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [title, setTitle] = useState('');
  const [steps, setSteps] = useState<StepT[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await api<{walkthrough: WalkthroughRow; product: {name: string} | null; urls: Record<string, string>}>(`/api/walkthroughs/${id}`, 'GET');
      setRow(d.walkthrough);
      setTitle(d.walkthrough.title);
      setSteps(d.walkthrough.steps);
      setUrls(d.urls);
      setProductName(d.product?.name ?? '');
      setDirty(false);
    } catch (e) {
      setError(message(e));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  function edit(i: number, patch: Partial<StepT>) {
    setSteps((all) => all.map((s, k) => (k === i ? {...s, ...patch} : s)));
    setDirty(true);
  }
  function editFocus(i: number, patch: Partial<FocusT>) {
    setSteps((all) =>
      all.map((s, k) => {
        if (k !== i || !s.focus) return s;
        const f = {...s.focus, ...patch};
        // Keep the box inside the picture.
        f.w = Math.min(1, Math.max(0.02, f.w));
        f.h = Math.min(1, Math.max(0.02, f.h));
        f.x = Math.min(1 - f.w, Math.max(0, f.x));
        f.y = Math.min(1 - f.h, Math.max(0, f.y));
        return {...s, focus: f};
      }),
    );
    setDirty(true);
  }
  function move(i: number, d: number) {
    setSteps((all) => {
      const j = i + d;
      if (j < 0 || j >= all.length) return all;
      const c = [...all];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
    setDirty(true);
  }
  function duplicate(i: number) {
    setSteps((all) => {
      if (all.length >= 14) return all;
      const c = [...all];
      c.splice(i + 1, 0, {...all[i], id: `w${Date.now().toString(36)}`, focus: all[i].focus ? {...all[i].focus!} : null});
      return c;
    });
    setDirty(true);
  }

  async function save(): Promise<boolean> {
    setBusy(true);
    setError('');
    setNote('');
    try {
      await api(`/api/walkthroughs/${id}`, 'PATCH', {title, steps});
      setDirty(false);
      setNote('Saved.');
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function openStudio() {
    if (dirty && !(await save())) return;
    router.push(`/studio?walkthrough=${id}`);
  }

  async function remove() {
    if (!confirm('Delete this walkthrough?')) return;
    try {
      await api(`/api/walkthroughs/${id}`, 'DELETE');
      router.push('/walkthroughs');
    } catch (e) {
      setError(message(e));
    }
  }

  if (!row) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';
  const total = steps.reduce((n, s) => n + s.durationSec, 0);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <a href="/walkthroughs" className="text-sm text-blue-700 underline">All walkthroughs</a>
      <p className="mt-2 text-xs text-gray-500">{productName} · {FORMATS[row.format].label} · about {Math.round(total)} seconds</p>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {note && <p className="mt-3 rounded bg-green-50 p-3 text-sm text-green-800">{note}</p>}

      <label className="mt-3 block text-sm">
        Title
        <input className={input} maxLength={120} value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} />
      </label>
      <p className="mt-2 text-xs text-gray-500">
        The AI measured each highlight box by eye, so check them. The yellow box shows what the video will point at; use the sliders to move or resize it.
      </p>

      <ol className="mt-4 space-y-4">
        {steps.map((s, i) => (
          <li key={s.id} className="rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Step {i + 1}</span>
              <span className="flex gap-2 text-xs">
                <button className="underline" onClick={() => move(i, -1)} disabled={i === 0}>Up</button>
                <button className="underline" onClick={() => move(i, 1)} disabled={i === steps.length - 1}>Down</button>
                <button className="underline" onClick={() => duplicate(i)} disabled={steps.length >= 14}>Copy step</button>
                <button className="text-red-700 underline" onClick={() => { setSteps((a) => a.filter((_, k) => k !== i)); setDirty(true); }} disabled={steps.length <= 1}>Remove</button>
              </span>
            </div>

            <div className="relative mt-2 overflow-hidden rounded border border-gray-300 bg-gray-100" style={{aspectRatio: String(s.aspect)}}>
              {urls[s.path] && s.video ? (
                <video src={`${urls[s.path]}#t=${s.video.startSec}`} muted controls preload="metadata" className="absolute inset-0 h-full w-full" />
              ) : (
                urls[s.path] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[s.path]} alt="" className="absolute inset-0 h-full w-full" />
                )
              )}
              {s.focus && (
                <div
                  className="pointer-events-none absolute border-4 border-yellow-400"
                  style={{left: `${s.focus.x * 100}%`, top: `${s.focus.y * 100}%`, width: `${s.focus.w * 100}%`, height: `${s.focus.h * 100}%`, boxShadow: '0 0 0 9999px rgba(0,0,0,0.35)'}}
                />
              )}
            </div>

            <label className="mt-2 block text-xs">Heading<input className={input} maxLength={80} value={s.title} onChange={(e) => edit(i, {title: e.target.value})} /></label>
            <label className="mt-2 block text-xs">What is said<textarea className={input} rows={3} maxLength={500} value={s.narration} onChange={(e) => edit(i, {narration: e.target.value})} /></label>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs">
              {s.video ? (
                <>
                  <label>Start <input type="number" min={0} step={0.1} className="ml-1 w-20 rounded border px-2 py-1" value={s.video.startSec} onChange={(e) => { const a = Math.max(0, Number(e.target.value) || 0); edit(i, {video: {startSec: a, endSec: Math.max(a + 2, s.video!.endSec)}, durationSec: Math.min(60, Math.max(2, Math.round((Math.max(a + 2, s.video!.endSec) - a) * 10) / 10))}); }} /></label>
                  <label>End <input type="number" min={0} step={0.1} className="ml-1 w-20 rounded border px-2 py-1" value={s.video.endSec} onChange={(e) => { const b = Math.max(s.video!.startSec + 2, Number(e.target.value) || 0); edit(i, {video: {startSec: s.video!.startSec, endSec: b}, durationSec: Math.min(60, Math.max(2, Math.round((b - s.video!.startSec) * 10) / 10))}); }} /></label>
                  <span className="text-gray-500">{s.durationSec} s of recording</span>
                </>
              ) : (
                <label>Seconds <input type="number" min={3} max={20} className="ml-1 w-16 rounded border px-2 py-1" value={s.durationSec} onChange={(e) => edit(i, {durationSec: Math.min(20, Math.max(3, Number(e.target.value) || 3))})} /></label>
              )}
              <label>
                <input type="checkbox" className="mr-1" checked={!!s.focus} onChange={(e) => edit(i, {focus: e.target.checked ? DEFAULT_FOCUS : null})} />
                Point at part of the screen
              </label>
            </div>
            {s.focus && (
              <div className="mt-2 space-y-1 text-xs">
                <label className="block">Label on the screen<input className={input} maxLength={60} value={s.focus.label ?? ''} onChange={(e) => editFocus(i, {label: e.target.value})} /></label>
                {(
                  [['x', 'Left'], ['y', 'Top'], ['w', 'Width'], ['h', 'Height']] as const
                ).map(([key, text]) => (
                  <label key={key} className="flex items-center gap-2">
                    <span className="w-14">{text}</span>
                    <input type="range" min={0} max={1} step={0.01} className="flex-1" value={s.focus![key]} onChange={(e) => { const p: Partial<FocusT> = {}; p[key] = Number(e.target.value); editFocus(i, p); }} />
                  </label>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>

      <div className="mt-6 flex flex-wrap gap-3">
        <button onClick={() => void save()} disabled={busy || !dirty} className="rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? 'Saving…' : 'Save'}</button>
        <button onClick={() => void openStudio()} disabled={busy} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Open in the Content Studio</button>
      </div>
      <p className="mt-2 text-xs text-gray-500">The studio adds the narration voice and music, and exports the MP4.</p>
      <button onClick={() => void remove()} className="mt-8 text-sm text-red-700 underline">Delete this walkthrough</button>
    </main>
  );
}

// SuspenseWrap: Next needs a Suspense around pages that read the address (useParams).
export default function WalkthroughPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">Loading…</main>}>
      <WalkthroughPageInner />
    </Suspense>
  );
}
