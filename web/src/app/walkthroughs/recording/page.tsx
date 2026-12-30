// 19a recording walkthrough page.tsx
'use client';
import {useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase/client';
import {COST} from '@/lib/pricing';
import {TONES} from '@/lib/scripts';
import {FORMATS} from '@/lib/format';
import {MAX_FRAMES, MAX_RECORDING_BYTES, MAX_RECORDING_SEC, MIME_EXT, type SegmentSuggestion} from '@/lib/recordings';

type Product = {id: string; name: string};
type Meta = {duration: number; width: number; height: number};

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const sec = (n: number) => Math.round(n * 10) / 10;

function mimeOf(file: File): string {
  if (MIME_EXT[file.type]) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  return ext === 'mov' ? 'video/quicktime' : ext === 'webm' ? 'video/webm' : ext === 'mp4' ? 'video/mp4' : file.type;
}

// Takes sample pictures from the video on this computer, so no big file has to be sent to the AI.
async function grabFrames(url: string, duration: number): Promise<{t: number; data: string}[]> {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.src = url;
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error('This video could not be read in your browser. Try an MP4 file.'));
  });
  const n = Math.min(MAX_FRAMES, Math.max(3, Math.ceil(duration / 5)));
  const scale = Math.min(1, 640 / video.videoWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser cannot take sample pictures.');
  const out: {t: number; data: string}[] = [];
  for (let i = 0; i < n; i++) {
    const t = Math.min(duration - 0.1, (duration * (i + 0.5)) / n);
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      video.currentTime = t;
    });
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    out.push({t: sec(t), data: canvas.toDataURL("image/jpeg", 0.6)});
  }
  return out;
}

export default function RecordingPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [productId, setProductId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [meta, setMeta] = useState<Meta | null>(null);
  const [rec, setRec] = useState<{id: string} | null>(null);
  const [steps, setSteps] = useState<SegmentSuggestion[]>([]);
  const [title, setTitle] = useState('');
  const [form, setForm] = useState({goal: '', format: 'landscape', tone: 'friendly', language: 'English'});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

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

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  function choose(f: File | undefined) {
    setError('');
    setRec(null);
    setSteps([]);
    setMeta(null);
    if (!f) return;
    if (!MIME_EXT[mimeOf(f)]) return setError('Please choose an MP4, MOV or WebM video.');
    if (f.size > MAX_RECORDING_BYTES) return setError('That video is bigger than 50 MB. Record a shorter clip or lower the screen resolution.');
    setFile(f);
    setUrl(URL.createObjectURL(f));
  }

  async function upload() {
    if (!file || !meta) return;
    setBusy('upload');
    setError('');
    try {
      const res = await fetch('/api/recordings', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({productId, fileName: file.name, size: file.size, mime: mimeOf(file)}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not start the upload.');
      const {error: upErr} = await createClient().storage.from('recordings').uploadToSignedUrl(data.path, data.token, file, {contentType: mimeOf(file)});
      if (upErr) throw new Error('The upload failed. Please check your connection and try again.');
      setRec({id: data.id});
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  async function suggest() {
    if (!rec || !meta) return;
    setBusy('suggest');
    setError('');
    try {
      const frames = await grabFrames(url, meta.duration);
      const res = await fetch(`/api/recordings/${rec.id}/analyze`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({durationSec: meta.duration, frames, goal: form.goal, tone: form.tone, language: form.language}),
      });
      const data = await res.json().catch(() => ({}));
      window.dispatchEvent(new Event('credits-changed'));
      if (!res.ok) throw new Error(data.error || 'The AI could not study the recording.');
      setSteps(data.segments as SegmentSuggestion[]);
      setTitle(data.title as string);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  function edit(i: number, patch: Partial<SegmentSuggestion>) {
    setSteps((all) => all.map((s, k) => (k === i ? {...s, ...patch} : s)));
  }
  const now = () => sec(videoRef.current?.currentTime ?? 0);

  async function save() {
    if (!rec || !meta) return;
    setBusy('save');
    setError('');
    try {
      const res = await fetch(`/api/recordings/${rec.id}/walkthrough`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          title: title || 'Product walkthrough',
          format: form.format,
          tone: form.tone,
          language: form.language,
          aspect: meta.width / meta.height,
          durationSec: meta.duration,
          steps,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save the walkthrough.');
      router.push(`/walkthroughs/${data.id}`);
    } catch (e) {
      setError(message(e));
      setBusy('');
    }
  }

  if (!products) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  if (products.length === 0) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Walkthrough from a screen recording</h1>
        <p className="mt-2 text-gray-600">Add a product first.</p>
        <a href="/products" className="mt-4 inline-block rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Add a product</a>
      </main>
    );
  }
  const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';
  const frames = meta ? Math.min(MAX_FRAMES, Math.max(3, Math.ceil(meta.duration / 5))) : 0;
  const cost = COST.recordingBase + COST.recordingPerThreeFrames * Math.ceil(frames / 3);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <a href="/walkthroughs" className="text-sm text-blue-700 underline">Walkthroughs</a>
      <h1 className="mt-2 text-2xl font-bold">Walkthrough from a screen recording</h1>
      <p className="mt-1 text-gray-600">
        Record your screen with any recorder (Windows: Win + G, or OBS), keep to one feature, and hide passwords and private data. MP4, MOV or WebM, up to 50 MB and 10 minutes.
      </p>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <section className="mt-6 space-y-3 rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold">1. Choose and upload the recording</h2>
        <label className="block text-sm">
          Product
          <select className={input} value={productId} onChange={(e) => setProductId(e.target.value)} disabled={!!rec}>
            {products.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </select>
        </label>
        <input type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" disabled={busy !== '' || !!rec} onChange={(e) => choose(e.target.files?.[0])} className="text-sm" />
        {url && (
          <video
            ref={videoRef}
            src={url}
            controls
            className="w-full max-w-xl rounded border border-gray-300"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (!isFinite(v.duration) || v.duration > MAX_RECORDING_SEC) {
                setMeta(null);
                setError('The video must be 10 minutes or shorter.');
                return;
              }
              setMeta({duration: sec(v.duration), width: v.videoWidth, height: v.videoHeight});
            }}
          />
        )}
        {meta && !rec && (
          <button onClick={() => void upload()} disabled={busy !== ''} className="rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy === 'upload' ? 'Uploading…' : 'Upload the recording'}
          </button>
        )}
        {rec && <p className="text-sm text-green-700">Uploaded. Your recording is private to you.</p>}
      </section>

      {rec && meta && (
        <section className="mt-6 space-y-3 rounded-lg border border-gray-200 p-4">
          <h2 className="font-semibold">2. Let the AI suggest the steps</h2>
          <p className="text-xs text-gray-500">The AI looks at {frames} sample pictures taken from the video (it cannot see what happens between them) and suggests steps. You review everything before anything is made.</p>
          <label className="block text-sm">
            What should the video show? (optional)
            <textarea className={input} rows={2} maxLength={500} value={form.goal} onChange={(e) => setForm({...form, goal: e.target.value})} />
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
          <div className="flex flex-wrap gap-3">
            <button onClick={() => void suggest()} disabled={busy !== ''} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {busy === 'suggest' ? 'Studying the recording… (up to two minutes)' : `Suggest steps (${cost} credits)`}
            </button>
            <button
              onClick={() => setSteps((s) => [...s, {startSec: 0, endSec: Math.min(meta.duration, 8), title: '', narration: '', focus: null}].slice(0, 14))}
              disabled={busy !== ''}
              className="rounded border border-gray-400 px-4 py-2 text-sm disabled:opacity-50"
            >
              Add a step myself
            </button>
          </div>
        </section>
      )}

      {rec && meta && steps.length > 0 && (
        <section className="mt-6 rounded-lg border border-gray-200 p-4">
          <h2 className="font-semibold">3. Check the steps</h2>
          <p className="mt-1 text-xs text-gray-500">Play the video above, then press “Use player time” to set where a step starts and ends. Parts of the recording that are in no step are left out of the video.</p>
          <label className="mt-3 block text-sm">
            Title
            <input className={input} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <ol className="mt-3 space-y-3">
            {steps.map((s, i) => (
              <li key={i} className="rounded border border-gray-200 p-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold">Step {i + 1}</span>
                  <button className="text-xs text-red-700 underline" onClick={() => setSteps((a) => a.filter((_, k) => k !== i))}>Remove</button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                  <label>Start <input type="number" min={0} max={meta.duration} step={0.1} className="ml-1 w-20 rounded border px-2 py-1" value={s.startSec} onChange={(e) => edit(i, {startSec: Math.max(0, Number(e.target.value) || 0)})} /></label>
                  <button className="underline" onClick={() => edit(i, {startSec: now()})}>Use player time</button>
                  <label>End <input type="number" min={0} max={meta.duration} step={0.1} className="ml-1 w-20 rounded border px-2 py-1" value={s.endSec} onChange={(e) => edit(i, {endSec: Math.min(meta.duration, Number(e.target.value) || 0)})} /></label>
                  <button className="underline" onClick={() => edit(i, {endSec: now()})}>Use player time</button>
                  <span className="text-gray-500">{sec(Math.max(0, s.endSec - s.startSec))} s</span>
                </div>
                <label className="mt-2 block text-xs">Heading<input className={input} maxLength={80} value={s.title} onChange={(e) => edit(i, {title: e.target.value})} /></label>
                <label className="mt-2 block text-xs">What is said<textarea className={input} rows={2} maxLength={500} value={s.narration} onChange={(e) => edit(i, {narration: e.target.value})} /></label>
                <p className="mt-2 text-xs text-gray-500">
                  {s.focus ? `Points at: ${s.focus.label || 'a part of the screen'}. ` : 'No highlight. '}
                  You can move the highlight box on the next screen.
                </p>
              </li>
            ))}
          </ol>
          <button
            onClick={() => void save()}
            disabled={busy !== '' || steps.some((s) => s.endSec - s.startSec < 2 || !s.title.trim() || !s.narration.trim())}
            className="mt-4 rounded bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            {busy === 'save' ? 'Saving…' : 'Save the walkthrough'}
          </button>
          <p className="mt-1 text-xs text-gray-500">Every step needs a heading, words, and at least 2 seconds.</p>
        </section>
      )}
    </main>
  );
}
