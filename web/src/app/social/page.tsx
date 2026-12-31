// 21a social page.tsx
'use client';
import {useCallback, useEffect, useState} from 'react';
import {COST} from '@/lib/pricing';
import {postText, SOCIAL, SOCIAL_IDS, type SocialId, type SocialRow} from '@/lib/social';
import {makeZip, type ZipFile} from '@/lib/zipStore';
import {drawGraphic, loadImages} from '@/lib/graphicsDraw';
import type {GraphicRow} from '@/lib/graphics';

type Product = {id: string; name: string};
type Pick = {id: string; title: string};

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';

async function api<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : {'Content-Type': 'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (method === 'POST') window.dispatchEvent(new Event('credits-changed'));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data as T;
}

const safe = (s: string) => s.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'file';

async function graphicPng(id: string): Promise<Uint8Array | null> {
  const d = await api<{graphic: GraphicRow; urls: Record<string, string>}>(`/api/graphics/${id}`);
  const imgs = await loadImages(d.urls);
  const c = document.createElement('canvas');
  c.width = d.graphic.spec.width;
  c.height = d.graphic.spec.height;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  drawGraphic(ctx, d.graphic.spec, imgs);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

export default function SocialPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [productId, setProductId] = useState('');
  const [scripts, setScripts] = useState<Pick[]>([]);
  const [graphics, setGraphics] = useState<Pick[]>([]);
  const [posts, setPosts] = useState<SocialRow[]>([]);
  const [platforms, setPlatforms] = useState<SocialId[]>(['youtube', 'tiktok', 'instagram']);
  const [scriptId, setScriptId] = useState('');
  const [graphicId, setGraphicId] = useState('');
  const [brief, setBrief] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const d = await api<{products: Product[]}>('/api/products');
        setProducts(d.products);
        const wanted = new URLSearchParams(window.location.search).get('product');
        setProductId(d.products.find((p) => p.id === wanted)?.id ?? d.products[0]?.id ?? '');
      } catch (e) {
        setError(message(e));
      }
    })();
  }, []);

  const reload = useCallback(async () => {
    if (!productId) return;
    try {
      const [p, s, g] = await Promise.all([
        api<{posts: SocialRow[]}>(`/api/social?productId=${productId}`),
        api<{scripts: {id: string; title: string}[]}>(`/api/scripts?productId=${productId}`),
        api<{graphics: {id: string; title: string}[]}>(`/api/graphics?productId=${productId}`),
      ]);
      setPosts(p.posts);
      setScripts(s.scripts);
      setGraphics(g.graphics);
    } catch (e) {
      setError(message(e));
    }
  }, [productId]);

  useEffect(() => {
    setScriptId('');
    setGraphicId('');
    void reload();
  }, [reload]);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setBusy('gen');
    setError('');
    setNote('');
    try {
      await api('/api/social', 'POST', {productId, platforms, scriptId: scriptId || null, graphicId: graphicId || null, brief: brief.trim() || undefined});
      await reload();
      setNote('Posts written. Read them, edit them, then copy or download the pack.');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy('');
    }
  }

  async function pack() {
    setBusy('zip');
    setError('');
    setNote('');
    try {
      const files: ZipFile[] = [];
      const enc = new TextEncoder();
      const product = products?.find((p) => p.id === productId)?.name ?? 'product';
      files.push({
        name: 'README.txt',
        data: enc.encode(
          `Publishing pack for ${product}\n\nEach .txt file has the title, description and hashtags for one platform. ` +
            'Check each platform\'s current limits and rules, then paste and post by hand. Nothing was posted for you.\n',
        ),
      });
      const done = new Map<string, Uint8Array | null>();
      for (const p of posts.filter((x) => x.status !== 'draft' || true)) {
        files.push({name: `${p.platform}-${safe(p.title)}.txt`, data: enc.encode(postText(p))});
        if (p.graphic_id && !done.has(p.graphic_id)) {
          try {
            done.set(p.graphic_id, await graphicPng(p.graphic_id));
          } catch {
            done.set(p.graphic_id, null);
          }
        }
        const png = p.graphic_id ? done.get(p.graphic_id) : null;
        if (png && !files.some((f) => f.name === `graphic-${p.graphic_id}.png`)) files.push({name: `graphic-${p.graphic_id}.png`, data: png});
      }
      const blob = makeZip(files);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${safe(product)}-publishing-pack.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy('');
    }
  }

  if (!products) return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  if (products.length === 0) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">Social media posts</h1>
        <a href="/products" className="mt-4 inline-block rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Add a product first</a>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Social media posts</h1>
      <p className="mt-1 text-gray-600">Titles, descriptions and hashtags for each platform, plus a download pack. You post by hand: Imanovera does not post for you.</p>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {note && <p className="mt-3 rounded bg-green-50 p-3 text-sm text-green-800">{note}</p>}

      <form onSubmit={generate} className="mt-6 space-y-3 rounded-lg border border-gray-200 p-4">
        <label className="block text-sm">
          Product
          <select className={input} value={productId} onChange={(e) => setProductId(e.target.value)}>
            {products.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </select>
        </label>
        <fieldset className="text-sm">
          <legend>Platforms</legend>
          <div className="mt-1 flex flex-wrap gap-3">
            {SOCIAL_IDS.map((id) => (
              <label key={id} className="flex items-center gap-1">
                <input type="checkbox" checked={platforms.includes(id)} onChange={(e) => setPlatforms(e.target.checked ? [...platforms, id] : platforms.filter((x) => x !== id))} />
                {SOCIAL[id].label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            Video script it goes with (optional)
            <select className={input} value={scriptId} onChange={(e) => setScriptId(e.target.value)}>
              <option value="">None</option>
              {scripts.map((s) => (<option key={s.id} value={s.id}>{s.title}</option>))}
            </select>
          </label>
          <label className="block text-sm">
            Graphic to include in the pack (optional)
            <select className={input} value={graphicId} onChange={(e) => setGraphicId(e.target.value)}>
              <option value="">None</option>
              {graphics.map((g) => (<option key={g.id} value={g.id}>{g.title}</option>))}
            </select>
          </label>
        </div>
        <label className="block text-sm">
          Anything to mention? (optional)
          <textarea className={input} rows={2} maxLength={500} value={brief} onChange={(e) => setBrief(e.target.value)} />
        </label>
        <button disabled={busy !== '' || platforms.length === 0} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy === 'gen' ? 'Writing…' : `Write the posts (${COST.social} credits)`}
        </button>
      </form>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Your posts</h2>
        {posts.length > 0 && (
          <button onClick={() => void pack()} disabled={busy !== ''} className="rounded border border-blue-700 px-3 py-1.5 text-sm font-semibold text-blue-700 disabled:opacity-50">
            {busy === 'zip' ? 'Preparing…' : 'Download publishing pack (.zip)'}
          </button>
        )}
      </div>
      <div className="mt-3 space-y-4">
        {posts.length === 0 && <p className="text-sm text-gray-500">None yet for this product.</p>}
        {posts.map((p) => (
          <PostCard key={p.id} post={p} graphics={graphics} onChanged={reload} onError={setError} />
        ))}
      </div>
      <p className="mt-6 text-xs text-gray-500">Limits shown are the platforms&rsquo; usual ones and can change. Check each platform before you post.</p>
    </main>
  );
}

function PostCard({post, graphics, onChanged, onError}: {post: SocialRow; graphics: Pick[]; onChanged: () => Promise<void>; onError: (m: string) => void}) {
  const lim = SOCIAL[post.platform];
  const [title, setTitle] = useState(post.title);
  const [desc, setDesc] = useState(post.description);
  const [tags, setTags] = useState(post.hashtags.join(' '));
  const [url, setUrl] = useState(post.published_url ?? '');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const tagList = tags.split(/[\s,#]+/).filter(Boolean);
  const dirty = title !== post.title || desc !== post.description || tagList.join(' ') !== post.hashtags.join(' ');

  async function patch(body: Record<string, unknown>) {
    setSaving(true);
    onError('');
    try {
      await api(`/api/social/${post.id}`, 'PATCH', body);
      await onChanged();
    } catch (e) {
      onError(message(e));
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(postText({platform: post.platform, title, description: desc, hashtags: tagList}));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError('Could not copy. Select the text and copy it by hand.');
    }
  }

  async function remove() {
    if (!confirm('Delete this post?')) return;
    try {
      await api(`/api/social/${post.id}`, 'DELETE');
      await onChanged();
    } catch (e) {
      onError(message(e));
    }
  }

  const over = (n: number, max: number) => (n > max ? 'text-red-700' : 'text-gray-500');
  return (
    <section className="rounded-lg border border-gray-200 p-4 text-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{lim.label}</h3>
        <span className={`rounded px-2 py-0.5 text-xs ${post.status === 'published' ? 'bg-green-100 text-green-800' : post.status === 'ready' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100'}`}>
          {post.status === 'published' ? 'Posted by you' : post.status === 'ready' ? 'Ready' : 'Draft'}
        </span>
      </div>
      <label className="mt-2 block">
        Title <span className={`text-xs ${over(title.length, lim.title)}`}>{title.length}/{lim.title}</span>
        <input className={input} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="mt-2 block">
        Description <span className={`text-xs ${over(desc.length, lim.description)}`}>{desc.length}/{lim.description}</span>
        <textarea className={input} rows={5} maxLength={5000} value={desc} onChange={(e) => setDesc(e.target.value)} />
      </label>
      <label className="mt-2 block">
        Hashtags <span className={`text-xs ${over(tagList.length, lim.tags)}`}>{tagList.length}/{lim.tags}</span>
        <input className={input} value={tags} onChange={(e) => setTags(e.target.value)} />
      </label>
      {graphics.length > 0 && (
        <label className="mt-2 block">
          Graphic
          <select className={input} value={post.graphic_id ?? ''} onChange={(e) => void patch({graphicId: e.target.value || null})}>
            <option value="">None</option>
            {graphics.map((g) => (<option key={g.id} value={g.id}>{g.title}</option>))}
          </select>
        </label>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={() => void patch({title, description: desc, hashtags: tagList})} disabled={!dirty || saving} className="rounded bg-gray-900 px-3 py-1.5 text-white disabled:opacity-40">Save</button>
        <button onClick={() => void copy()} className="rounded border border-gray-400 px-3 py-1.5">{copied ? 'Copied' : 'Copy text'}</button>
        {post.status === 'draft' && <button onClick={() => void patch({status: 'ready'})} disabled={saving || dirty} className="rounded border border-blue-700 px-3 py-1.5 text-blue-700 disabled:opacity-40">Mark ready</button>}
        {post.status === 'ready' && <button onClick={() => void patch({status: 'draft'})} disabled={saving} className="underline">Back to draft</button>}
        <button onClick={() => void remove()} className="ml-auto text-red-700 underline">Delete</button>
      </div>
      <div className="mt-3 border-t pt-3">
        {post.status === 'published' ? (
          <p className="text-xs text-gray-600">
            Marked as posted {post.published_at ? new Date(post.published_at).toLocaleDateString() : ''}.{' '}
            {post.published_url && <a className="text-blue-700 underline" href={post.published_url} target="_blank" rel="noopener noreferrer">Open the post</a>}{' '}
            <button className="underline" onClick={() => void patch({status: 'ready'})}>Undo</button>
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1.5" placeholder="Link to your post, once it is live (optional)" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button onClick={() => void patch({status: 'published', publishedUrl: url.trim()})} disabled={saving || dirty} className="rounded border border-green-700 px-3 py-1.5 text-green-800 disabled:opacity-40">I posted this</button>
          </div>
        )}
      </div>
    </section>
  );
}
