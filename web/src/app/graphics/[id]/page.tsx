// 20a graphic editor page.tsx
'use client';
import {useCallback, useEffect, useRef, useState, Suspense} from 'react';
import {useParams, useRouter} from 'next/navigation';
import {COST} from '@/lib/pricing';
import {readableOn} from '@/lib/scripts';
import {buildLayers, copyFromLayers, PRESETS, TEMPLATES, type GraphicRow, type LayerT, type SpecT, type TemplateId} from '@/lib/graphics';
import {drawGraphic, loadImages} from '@/lib/graphicsDraw';

type AssetRef = {kind: string; path: string; fileName: string};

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

function Slider({label, value, min, max, step, onChange}: {label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void}) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="w-16">{label}</span>
      <input type="range" className="flex-1" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function GraphicPageInner() {
  const {id} = useParams<{id: string}>();
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [row, setRow] = useState<GraphicRow | null>(null);
  const [spec, setSpec] = useState<SpecT | null>(null);
  const [title, setTitle] = useState('');
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [imgs, setImgs] = useState<Record<string, HTMLImageElement>>({});
  const [assets, setAssets] = useState<AssetRef[]>([]);
  const [selected, setSelected] = useState('');
  const [bgPrompt, setBgPrompt] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await api<{graphic: GraphicRow; urls: Record<string, string>; assets: AssetRef[]}>(`/api/graphics/${id}`, 'GET');
      setRow(d.graphic);
      setSpec(d.graphic.spec);
      setTitle(d.graphic.title);
      setUrls(d.urls);
      setAssets(d.assets);
      setBgPrompt(d.graphic.bg_prompt ?? '');
      setSelected(d.graphic.spec.layers.find((l) => l.type === 'text')?.id ?? '');
      setDirty(false);
    } catch (e) {
      setError(message(e));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let live = true;
    void loadImages(urls).then((m) => live && setImgs(m));
    return () => {
      live = false;
    };
  }, [urls]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !spec) return;
    c.width = spec.width;
    c.height = spec.height;
    const ctx = c.getContext('2d');
    if (ctx) drawGraphic(ctx, spec, imgs);
  }, [spec, imgs]);

  function change(next: SpecT) {
    setSpec(next);
    setDirty(true);
  }
  function patchLayer(layerId: string, patch: Record<string, unknown>) {
    if (!spec) return;
    change({...spec, layers: spec.layers.map((l) => (l.id === layerId ? ({...l, ...patch} as LayerT) : l))});
  }
  function moveLayer(layerId: string, d: number) {
    if (!spec) return;
    const i = spec.layers.findIndex((l) => l.id === layerId);
    const j = i + d;
    if (i < 0 || j < 0 || j >= spec.layers.length) return;
    const c = [...spec.layers];
    [c[i], c[j]] = [c[j], c[i]];
    change({...spec, layers: c});
  }
  function addText() {
    if (!spec || spec.layers.length >= 24) return;
    const lid = `t${Date.now().toString(36)}`;
    change({
      ...spec,
      layers: [...spec.layers, {id: lid, type: 'text', text: 'New text', x: 0.1, y: 0.1, w: 0.4, h: 0.12, size: 0.04, weight: 700, color: readableOn(spec.background.color), align: 'left', bg: null}],
    });
    setSelected(lid);
  }
  function addImage(path: string) {
    if (!spec || spec.layers.length >= 24 || !path) return;
    const lid = `i${Date.now().toString(36)}`;
    change({...spec, layers: [...spec.layers, {id: lid, type: 'image', path, x: 0.1, y: 0.1, w: 0.3, h: 0.3 * (spec.width / spec.height), fit: 'contain', radius: 0.01}]});
    setSelected(lid);
  }
  function relayout(template: TemplateId) {
    if (!spec) return;
    if (!confirm('Change the layout? Moves and sizes you set by hand will be reset. Your words stay.')) return;
    const copy = copyFromLayers(spec.layers, {headline: title, sub: '', cta: '', badge: ''});
    const dark = spec.background.imagePath ? true : readableOn(spec.background.color) === '#ffffff';
    const layers = buildLayers(
      template,
      {width: spec.width, height: spec.height},
      copy,
      {bg: spec.background.color, accent: spec.meta.accent, text: spec.background.imagePath ? '#ffffff' : dark ? '#ffffff' : '#111111'},
      {heroPath: spec.meta.heroPath, logoPath: spec.meta.logoPath},
    );
    change({...spec, layers, meta: {...spec.meta, template}});
    setSelected(layers.find((l) => l.id === 'headline')?.id ?? '');
  }

  async function save(): Promise<boolean> {
    if (!spec) return false;
    setBusy('save');
    setError('');
    setNote('');
    try {
      await api(`/api/graphics/${id}`, 'PATCH', {title, spec});
      setDirty(false);
      setNote('Saved.');
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy('');
    }
  }

  async function newBackground() {
    if (dirty && !(await save())) return;
    setBusy('bg');
    setError('');
    setNote('');
    try {
      const r = await api<{spec: SpecT; urls: Record<string, string>}>(`/api/graphics/${id}/background`, 'POST', bgPrompt.trim() ? {prompt: bgPrompt.trim()} : {});
      setUrls((u) => ({...u, ...r.urls}));
      setSpec(r.spec);
      setNote('New background ready.');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  function download(type: 'image/png' | 'image/jpeg') {
    const c = canvasRef.current;
    if (!c) return;
    c.toBlob(
      (blob) => {
        if (!blob) return setError('Could not make the file. Please try again.');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${(title || 'graphic').replace(/[^\w-]+/g, '-').slice(0, 60)}.${type === 'image/png' ? 'png' : 'jpg'}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      },
      type,
      0.92,
    );
  }

  async function remove() {
    if (!confirm('Delete this graphic?')) return;
    try {
      await api(`/api/graphics/${id}`, 'DELETE');
      router.push('/graphics');
    } catch (e) {
      setError(message(e));
    }
  }

  if (!row || !spec) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';
  const layer = spec.layers.find((l) => l.id === selected);
  const label = (l: LayerT) => (l.type === 'text' ? `Text: ${l.text.slice(0, 24) || '(empty)'}` : l.type === 'image' ? 'Picture' : 'Shape');

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <a href="/graphics" className="text-sm text-blue-700 underline">All graphics</a>
      <p className="mt-2 text-xs text-gray-500">{PRESETS[row.preset]?.label} · {spec.width}×{spec.height}</p>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {note && <p className="mt-3 rounded bg-green-50 p-3 text-sm text-green-800">{note}</p>}

      <div className="mt-3 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div>
          <canvas ref={canvasRef} className="w-full rounded border border-gray-300 bg-white" style={{aspectRatio: `${spec.width} / ${spec.height}`, maxHeight: '80vh', objectFit: 'contain'}} />
          <div className="mt-3 flex flex-wrap gap-3">
            <button onClick={() => void save()} disabled={busy !== '' || !dirty} className="rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy === 'save' ? 'Saving…' : 'Save'}</button>
            <button onClick={() => download('image/png')} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Download PNG</button>
            <button onClick={() => download('image/jpeg')} className="rounded border border-blue-700 px-4 py-2 text-sm font-semibold text-blue-700">Download JPEG</button>
          </div>
          <p className="mt-2 text-xs text-gray-500">YouTube thumbnails must be under 2 MB: use JPEG if the PNG is too big. Download uses what you see; save first to keep your changes.</p>
        </div>

        <div className="space-y-4 text-sm">
          <label className="block">Name<input className={input} maxLength={120} value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} /></label>

          <section className="rounded border border-gray-200 p-3">
            <h2 className="font-semibold">Layout</h2>
            <select className={input} value={spec.meta.template} onChange={(e) => relayout(e.target.value as TemplateId)}>
              {TEMPLATES.map((t) => (<option key={t.id} value={t.id}>{t.label}</option>))}
            </select>
          </section>

          <section className="rounded border border-gray-200 p-3">
            <h2 className="font-semibold">Background</h2>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <label>Colour <input type="color" value={spec.background.color} onChange={(e) => change({...spec, background: {...spec.background, color: e.target.value}})} /></label>
              <label>
                <input type="checkbox" className="mr-1" checked={!!spec.background.color2} onChange={(e) => change({...spec, background: {...spec.background, color2: e.target.checked ? spec.meta.accent : null}})} />
                Fade to
              </label>
              {spec.background.color2 && <input type="color" value={spec.background.color2} onChange={(e) => change({...spec, background: {...spec.background, color2: e.target.value}})} />}
              <label>Accent <input type="color" value={spec.meta.accent} onChange={(e) => change({...spec, meta: {...spec.meta, accent: e.target.value}})} /></label>
            </div>
            {spec.background.imagePath && (
              <>
                <Slider label="Darken" value={spec.background.overlay} min={0} max={0.9} step={0.05} onChange={(v) => change({...spec, background: {...spec.background, overlay: v}})} />
                <button className="mt-1 text-xs text-red-700 underline" onClick={() => change({...spec, background: {...spec.background, imagePath: null, overlay: 0}})}>Remove the background picture</button>
              </>
            )}
            <label className="mt-2 block text-xs">AI background idea<input className={input} maxLength={400} placeholder="For example: soft blue waves" value={bgPrompt} onChange={(e) => setBgPrompt(e.target.value)} /></label>
            <button onClick={() => void newBackground()} disabled={busy !== ''} className="mt-2 rounded border border-gray-400 px-3 py-1.5 text-xs disabled:opacity-40">
              {busy === 'bg' ? 'Drawing…' : `Draw a background (${COST.graphicBackground} credits)`}
            </button>
          </section>

          <section className="rounded border border-gray-200 p-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Layers</h2>
              <button className="text-xs underline" onClick={addText}>Add text</button>
            </div>
            <ul className="mt-2 space-y-1">
              {[...spec.layers].reverse().map((l) => (
                <li key={l.id}>
                  <button onClick={() => setSelected(l.id)} className={`w-full truncate rounded px-2 py-1 text-left text-xs ${selected === l.id ? 'bg-blue-100' : 'hover:bg-gray-100'}`}>{label(l)}</button>
                </li>
              ))}
            </ul>
            {assets.length > 0 && (
              <label className="mt-2 block text-xs">
                Add a picture
                <select className={input} value="" onChange={(e) => addImage(e.target.value)}>
                  <option value="">Choose…</option>
                  {assets.map((a) => (<option key={a.path} value={a.path}>{a.kind}: {a.fileName}</option>))}
                </select>
              </label>
            )}
          </section>

          {layer && (
            <section className="space-y-2 rounded border border-gray-200 p-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{label(layer)}</h2>
                <span className="flex gap-2 text-xs">
                  <button className="underline" onClick={() => moveLayer(layer.id, 1)}>Forward</button>
                  <button className="underline" onClick={() => moveLayer(layer.id, -1)}>Back</button>
                  <button className="text-red-700 underline" onClick={() => change({...spec, layers: spec.layers.filter((l) => l.id !== layer.id)})}>Delete</button>
                </span>
              </div>
              {layer.type === 'text' && (
                <>
                  <textarea className={input} rows={2} maxLength={200} value={layer.text} onChange={(e) => patchLayer(layer.id, {text: e.target.value})} />
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label>Colour <input type="color" value={layer.color} onChange={(e) => patchLayer(layer.id, {color: e.target.value})} /></label>
                    <label>
                      <input type="checkbox" className="mr-1" checked={!!layer.bg} onChange={(e) => patchLayer(layer.id, {bg: e.target.checked ? spec.meta.accent : null})} />
                      Label behind
                    </label>
                    {layer.bg && <input type="color" value={layer.bg} onChange={(e) => patchLayer(layer.id, {bg: e.target.value})} />}
                    <select className="rounded border p-1" value={layer.weight} onChange={(e) => patchLayer(layer.id, {weight: Number(e.target.value)})}>
                      <option value={400}>Normal</option>
                      <option value={700}>Bold</option>
                      <option value={800}>Extra bold</option>
                    </select>
                    <select className="rounded border p-1" value={layer.align} onChange={(e) => patchLayer(layer.id, {align: e.target.value})}>
                      <option value="left">Left</option>
                      <option value="center">Centre</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                  <Slider label="Size" value={layer.size} min={0.01} max={0.15} step={0.0025} onChange={(v) => patchLayer(layer.id, {size: v})} />
                  <p className="text-xs text-gray-500">Text shrinks on its own if it does not fit the box.</p>
                </>
              )}
              {layer.type === 'image' && (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <select className="rounded border p-1" value={layer.fit} onChange={(e) => patchLayer(layer.id, {fit: e.target.value})}>
                    <option value="contain">Whole picture</option>
                    <option value="cover">Fill the box</option>
                  </select>
                  <select className="rounded border p-1" value={layer.path} onChange={(e) => patchLayer(layer.id, {path: e.target.value})}>
                    {assets.some((a) => a.path === layer.path) ? null : <option value={layer.path}>Current picture</option>}
                    {assets.map((a) => (<option key={a.path} value={a.path}>{a.kind}: {a.fileName}</option>))}
                  </select>
                </div>
              )}
              {layer.type === 'shape' && (
                <>
                  <label className="text-xs">Colour <input type="color" value={layer.color} onChange={(e) => patchLayer(layer.id, {color: e.target.value})} /></label>
                  <Slider label="See-through" value={layer.opacity} min={0} max={1} step={0.05} onChange={(v) => patchLayer(layer.id, {opacity: v})} />
                  <Slider label="Round" value={layer.radius} min={0} max={0.5} step={0.01} onChange={(v) => patchLayer(layer.id, {radius: v})} />
                </>
              )}
              <Slider label="Left" value={layer.x} min={-0.2} max={1} step={0.005} onChange={(v) => patchLayer(layer.id, {x: v})} />
              <Slider label="Top" value={layer.y} min={-0.2} max={1} step={0.005} onChange={(v) => patchLayer(layer.id, {y: v})} />
              <Slider label="Width" value={layer.w} min={0.02} max={1.2} step={0.005} onChange={(v) => patchLayer(layer.id, {w: v})} />
              <Slider label="Height" value={layer.h} min={0.02} max={1.2} step={0.005} onChange={(v) => patchLayer(layer.id, {h: v})} />
            </section>
          )}
        </div>
      </div>
      <button onClick={() => void remove()} className="mt-8 text-sm text-red-700 underline">Delete this graphic</button>
    </main>
  );
}

// SuspenseWrap: Next needs a Suspense around pages that read the address (useParams).
export default function GraphicPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">Loading…</main>}>
      <GraphicPageInner />
    </Suspense>
  );
}
