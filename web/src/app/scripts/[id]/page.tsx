// 17a script editor page.tsx
'use client';
import {useCallback, useEffect, useState, Suspense} from 'react';
import {useParams, useRouter} from 'next/navigation';
import {COST} from '@/lib/pricing';
import type {ScriptRow, SectionT, StorySceneT} from '@/lib/scripts';
import {FORMATS} from '@/lib/format';

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

async function api<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : {'Content-Type': 'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  window.dispatchEvent(new Event('credits-changed'));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data as T;
}

function ScriptPageInner() {
  const {id} = useParams<{id: string}>();
  const router = useRouter();
  const [script, setScript] = useState<ScriptRow | null>(null);
  const [productName, setProductName] = useState('');
  const [title, setTitle] = useState('');
  const [sections, setSections] = useState<SectionT[]>([]);
  const [board, setBoard] = useState<StorySceneT[]>([]);
  const [scriptDirty, setScriptDirty] = useState(false);
  const [boardDirty, setBoardDirty] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await api<{script: ScriptRow; product: {name: string} | null}>(`/api/scripts/${id}`, 'GET');
      setScript(d.script);
      setTitle(d.script.title);
      setSections(d.script.sections);
      setBoard(d.script.storyboard ?? []);
      setProductName(d.product?.name ?? '');
      setScriptDirty(false);
      setBoardDirty(false);
    } catch (e) {
      setError(message(e));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run<T>(name: string, fn: () => Promise<T>, done?: string): Promise<T | null> {
    setBusy(name);
    setError('');
    setNote('');
    try {
      const r = await fn();
      if (done) setNote(done);
      return r;
    } catch (e) {
      setError(message(e));
      return null;
    } finally {
      setBusy('');
    }
  }

  const saveScript = () =>
    run('save', async () => {
      await api(`/api/scripts/${id}`, 'PATCH', {title, sections});
      await load();
    }, 'Saved.');

  const approveScript = (approve: boolean) =>
    run('approve', async () => {
      await api(`/api/scripts/${id}`, 'PATCH', {title, sections, approveScript: approve});
      await load();
    }, approve ? 'Script approved. You can now make the storyboard.' : 'Script moved back to draft.');

  const revise = (sectionId?: string) =>
    run('revise', async () => {
      if (scriptDirty) await api(`/api/scripts/${id}`, 'PATCH', {title, sections});
      await api(`/api/scripts/${id}/revise`, 'POST', {instruction, sectionId});
      setInstruction('');
      await load();
    }, 'Done. Please read the changes.');

  const makeBoard = () =>
    run('board', async () => {
      await api(`/api/scripts/${id}/storyboard`, 'POST');
      await load();
    }, 'Storyboard ready. Edit it, then approve it.');

  const saveBoard = () =>
    run('saveboard', async () => {
      await api(`/api/scripts/${id}`, 'PATCH', {storyboard: board});
      await load();
    }, 'Storyboard saved.');

  const approveBoard = () =>
    run('approveboard', async () => {
      await api(`/api/scripts/${id}`, 'PATCH', {storyboard: board, approveStoryboard: true});
      await load();
    }, 'Storyboard approved.');

  async function remove() {
    if (!confirm('Delete this script and its storyboard?')) return;
    const r = await run('delete', () => api(`/api/scripts/${id}`, 'DELETE'));
    if (r) router.push('/scripts');
  }

  function editScene(i: number, patch: Partial<StorySceneT>) {
    setBoard((b) => b.map((s, k) => (k === i ? {...s, ...patch} : s)));
    setBoardDirty(true);
  }
  function moveScene(i: number, d: number) {
    setBoard((b) => {
      const j = i + d;
      if (j < 0 || j >= b.length) return b;
      const c = [...b];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
    setBoardDirty(true);
  }
  function addScene(after: number) {
    setBoard((b) => {
      const n: StorySceneT = {id: `sc${Date.now().toString(36)}`, narration: '', visual: '', animation: 'fade in', overlay: '', durationSec: 6, audio: 'none'};
      const c = [...b];
      c.splice(after + 1, 0, n);
      return c.slice(0, 20);
    });
    setBoardDirty(true);
  }

  if (!script) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;

  const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';
  const words = sections.reduce((n, s) => n + s.text.trim().split(/\s+/).filter(Boolean).length, 0);
  const approved = script.script_status === 'approved';
  const boardApproved = script.storyboard_status === 'approved';

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <a href="/scripts" className="text-sm text-blue-700 underline">All scripts</a>
      <p className="mt-2 text-xs text-gray-500">{productName} · {FORMATS[script.format].label}</p>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {note && <p className="mt-3 rounded bg-green-50 p-3 text-sm text-green-800">{note}</p>}

      <section className="mt-3 rounded-lg border border-gray-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">1. Script {approved && <span className="ml-2 rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">Approved</span>}</h2>
          <span className="text-xs text-gray-500">{words} words, about {Math.round(words / 2.4)} seconds</span>
        </div>
        <label className="mt-3 block text-sm">
          Title
          <input className={input} maxLength={120} value={title} onChange={(e) => { setTitle(e.target.value); setScriptDirty(true); }} />
        </label>
        {sections.map((s, i) => (
          <div key={s.id} className="mt-3">
            <div className="flex items-center justify-between">
              <label htmlFor={`sec-${s.id}`} className="text-sm font-medium">{s.label}</label>
              <button className="text-xs text-blue-700 underline" onClick={() => setTarget(target === s.id ? '' : s.id)}>
                {target === s.id ? 'Rewrite whole script instead' : 'Rewrite only this part'}
              </button>
            </div>
            <textarea
              id={`sec-${s.id}`}
              className={`${input} ${target === s.id ? 'border-blue-500' : ''}`}
              rows={3}
              maxLength={2500}
              value={s.text}
              onChange={(e) => { setSections((all) => all.map((x, k) => (k === i ? {...x, text: e.target.value} : x))); setScriptDirty(true); }}
            />
          </div>
        ))}
        <div className="mt-4 rounded bg-gray-50 p-3">
          <label className="block text-sm">
            Ask the AI to change {target ? `“${sections.find((s) => s.id === target)?.label}”` : 'the script'} ({COST.scriptRevise} credit)
            <input className={input} maxLength={300} placeholder="For example: make it shorter, use simpler words, make the ending stronger" value={instruction} onChange={(e) => setInstruction(e.target.value)} />
          </label>
          <button disabled={busy !== '' || instruction.trim().length < 3} onClick={() => void revise(target || undefined)} className="mt-2 rounded border border-gray-400 px-3 py-1.5 text-sm disabled:opacity-40">
            {busy === 'revise' ? 'Changing…' : 'Change it'}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button disabled={busy !== '' || !scriptDirty} onClick={() => void saveScript()} className="rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
            {busy === 'save' ? 'Saving…' : 'Save'}
          </button>
          {!approved ? (
            <button disabled={busy !== ''} onClick={() => void approveScript(true)} className="rounded bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
              Approve the script
            </button>
          ) : (
            <button disabled={busy !== ''} onClick={() => void approveScript(false)} className="rounded border border-gray-400 px-4 py-2 text-sm disabled:opacity-40">
              Edit again
            </button>
          )}
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold">2. Storyboard {boardApproved && <span className="ml-2 rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">Approved</span>}</h2>
        {!approved ? (
          <p className="mt-2 text-sm text-gray-600">Approve the script first. Then the AI splits it into scenes.</p>
        ) : (
          <>
            <button disabled={busy !== ''} onClick={() => void makeBoard()} className="mt-3 rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {busy === 'board' ? 'Making scenes…' : board.length ? `Make the storyboard again (${COST.storyboard} credits)` : `Make the storyboard (${COST.storyboard} credits)`}
            </button>
            {board.length > 0 && (
              <>
                <p className="mt-2 text-xs text-gray-500">Check each scene. You can change the words, picture idea and timing, move scenes and add or remove them.</p>
                <ol className="mt-3 space-y-3">
                  {board.map((s, i) => (
                    <li key={s.id} className="rounded border border-gray-200 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">Scene {i + 1}</span>
                        <span className="flex gap-2 text-xs">
                          <button className="underline" onClick={() => moveScene(i, -1)} disabled={i === 0}>Up</button>
                          <button className="underline" onClick={() => moveScene(i, 1)} disabled={i === board.length - 1}>Down</button>
                          <button className="underline" onClick={() => addScene(i)} disabled={board.length >= 20}>Add after</button>
                          <button className="text-red-700 underline" onClick={() => { setBoard((b) => b.filter((_, k) => k !== i)); setBoardDirty(true); }} disabled={board.length <= 1}>Remove</button>
                        </span>
                      </div>
                      <label className="mt-2 block text-xs">What is said<textarea className={input} rows={2} value={s.narration} onChange={(e) => editScene(i, {narration: e.target.value})} /></label>
                      <label className="mt-2 block text-xs">What we see<textarea className={input} rows={2} value={s.visual} onChange={(e) => editScene(i, {visual: e.target.value})} /></label>
                      <div className="mt-2 grid gap-2 sm:grid-cols-4">
                        <label className="block text-xs sm:col-span-2">On-screen heading<input className={input} maxLength={100} value={s.overlay} onChange={(e) => editScene(i, {overlay: e.target.value})} /></label>
                        <label className="block text-xs">Movement<input className={input} maxLength={300} value={s.animation} onChange={(e) => editScene(i, {animation: e.target.value})} /></label>
                        <label className="block text-xs">Seconds<input className={input} type="number" min={3} max={20} value={s.durationSec} onChange={(e) => editScene(i, {durationSec: Math.min(20, Math.max(3, Number(e.target.value) || 3))})} /></label>
                      </div>
                      <label className="mt-2 block text-xs">Sound note<input className={input} maxLength={300} value={s.audio} onChange={(e) => editScene(i, {audio: e.target.value})} /></label>
                    </li>
                  ))}
                </ol>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button disabled={busy !== '' || !boardDirty} onClick={() => void saveBoard()} className="rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Save storyboard</button>
                  {!boardApproved && (
                    <button disabled={busy !== ''} onClick={() => void approveBoard()} className="rounded bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Approve the storyboard</button>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </section>

      <section className="mt-6 rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold">3. Make the video</h2>
        {boardApproved && !boardDirty ? (
          <>
            <p className="mt-2 text-sm text-gray-600">Opens the Content Studio with your scenes. There you add pictures, voices and music, then export.</p>
            <a href={`/studio?script=${id}`} className="mt-3 inline-block rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Open in the Content Studio</a>
          </>
        ) : (
          <p className="mt-2 text-sm text-gray-600">Approve the storyboard to continue.</p>
        )}
      </section>

      <button onClick={() => void remove()} disabled={busy !== ''} className="mt-8 text-sm text-red-700 underline">Delete this script</button>
    </main>
  );
}

// SuspenseWrap: Next needs a Suspense around pages that read the address (useParams).
export default function ScriptPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">Loading…</main>}>
      <ScriptPageInner />
    </Suspense>
  );
}
