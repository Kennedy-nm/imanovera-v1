// 22a product detail page.tsx
'use client';
import {useCallback, useEffect, useState, Suspense} from 'react';
import {useParams, useRouter} from 'next/navigation';
import {CATEGORIES, type AnalysisT, type ProductRow} from '@/lib/products';
import {COST} from '@/lib/pricing';

type Asset = {id: string; kind: string; fileName: string; url: string};
type Form = {
  name: string;
  category: string;
  description: string;
  websiteUrl: string;
  targetAudience: string;
  mainProblem: string;
  benefits: string;
  features: string;
  pricing: string;
  callToAction: string;
  brandColours: string;
};

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const colours = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);

function toForm(p: ProductRow): Form {
  return {
    name: p.name,
    category: p.category,
    description: p.description,
    websiteUrl: p.website_url ?? '',
    targetAudience: p.target_audience,
    mainProblem: p.main_problem,
    benefits: p.benefits.join('\n'),
    features: p.features.join('\n'),
    pricing: p.pricing,
    callToAction: p.call_to_action,
    brandColours: p.brand_colours.join(', '),
  };
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

function ProductPageInner() {
  const {id} = useParams<{id: string}>();
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisT | null>(null);
  const [analysedAt, setAnalysedAt] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/products/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load the product.');
      setForm(toForm(data.product as ProductRow));
      setAnalysis((data.product as ProductRow).analysis);
      setAnalysedAt((data.product as ProductRow).analysis_at);
      setAssets(data.assets as Asset[]);
    } catch (e) {
      setError(message(e));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  function change<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((f) => (f ? {...f, [key]: value} : f));
    setDirty(true);
  }

  async function save(): Promise<boolean> {
    if (!form) return false;
    const bad = colours(form.brandColours).find((c) => !/^#[0-9a-fA-F]{6}$/.test(c));
    if (bad) {
      setError(`“${bad}” is not a colour code. Use codes like #1a73e8, separated by commas.`);
      return false;
    }
    setBusy('save');
    setError('');
    setNote('');
    try {
      const res = await fetch(`/api/products/${id}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          description: form.description,
          websiteUrl: form.websiteUrl,
          targetAudience: form.targetAudience,
          mainProblem: form.mainProblem,
          benefits: lines(form.benefits),
          features: lines(form.features),
          pricing: form.pricing,
          callToAction: form.callToAction,
          brandColours: colours(form.brandColours),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save.');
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

  async function analyse() {
    if (dirty && !(await save())) return;
    setBusy('analyse');
    setError('');
    setNote('');
    try {
      const res = await fetch(`/api/products/${id}/analyze`, {method: 'POST'});
      const data = await res.json().catch(() => ({}));
      window.dispatchEvent(new Event('credits-changed'));
      if (!res.ok) throw new Error(data.error || 'The analysis did not work.');
      setAnalysis(data.analysis as AnalysisT);
      setAnalysedAt(new Date().toISOString());
      setNote(data.siteNote ? `Done. Note: ${data.siteNote}` : 'Done. Please check the AI’s notes below.');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  async function upload(files: FileList | null, kind: string) {
    if (!files || files.length === 0) return;
    setBusy('upload');
    setError('');
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('kind', kind);
        const res = await fetch(`/api/products/${id}/assets`, {method: 'POST', body: fd});
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'The upload failed.');
      }
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  async function removeAsset(assetId: string) {
    setBusy('upload');
    try {
      await fetch(`/api/products/${id}/assets?assetId=${assetId}`, {method: 'DELETE'});
      await load();
    } finally {
      setBusy('');
    }
  }

  async function remove() {
    if (!confirm('Delete this product and its images? Videos you already made are not deleted.')) return;
    setBusy('delete');
    const res = await fetch(`/api/products/${id}`, {method: 'DELETE'});
    if (res.ok) router.push('/products');
    else {
      setError('Could not delete the product.');
      setBusy('');
    }
  }

  // Copies what the AI found into fields that are still empty. Nothing already written by the owner is changed.
  function useAnalysis() {
    if (!analysis || !form) return;
    setForm({
      ...form,
      targetAudience: form.targetAudience || analysis.customers,
      mainProblem: form.mainProblem || analysis.problems.join(' '),
      benefits: form.benefits || analysis.benefits.join('\n'),
      features: form.features || analysis.features.join('\n'),
    });
    setDirty(true);
    setNote('Empty fields were filled in. Check them, then press Save.');
  }

  if (!form) {
    return <main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">{error || 'Loading…'}</main>;
  }

  const input = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm';
  const label = 'block text-sm';

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <a href="/products" className="text-sm text-blue-700 underline">
        All products
      </a>
      <h1 className="mt-2 text-2xl font-bold">{form.name || 'Product'}</h1>
      <a href={`/assistant?product=${id}`} className="mt-1 inline-block text-sm text-blue-700 underline">
        Ask the AI Marketing Assistant about this product
      </a>
      <a href={`/walkthroughs?product=${id}`} className="ml-4 mt-1 inline-block text-sm text-blue-700 underline">
        Make a walkthrough video from screenshots
      </a>
      <a href={`/graphics?product=${id}`} className="ml-4 mt-1 inline-block text-sm text-blue-700 underline">
        Make a thumbnail or social graphic
      </a>
      <a href={`/social?product=${id}`} className="ml-4 mt-1 inline-block text-sm text-blue-700 underline">
        Write social media posts
      </a>
      <a href={`/campaigns?product=${id}`} className="ml-4 mt-1 inline-block text-sm text-blue-700 underline">
        Plan a campaign
      </a>
      {error && <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {note && <p className="mt-3 rounded bg-green-50 p-3 text-sm text-green-800">{note}</p>}

      <section className="mt-6 space-y-3 rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold">Product profile</h2>
        <label className={label}>
          Name
          <input className={input} maxLength={100} value={form.name} onChange={(e) => change('name', e.target.value)} />
        </label>
        <label className={label}>
          Kind of product
          <select className={input} value={form.category} onChange={(e) => change('category', e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Description
          <textarea className={input} rows={4} maxLength={4000} value={form.description} onChange={(e) => change('description', e.target.value)} />
        </label>
        <label className={label}>
          Website
          <input className={input} type="url" placeholder="https://" value={form.websiteUrl} onChange={(e) => change('websiteUrl', e.target.value)} />
        </label>
        <label className={label}>
          Who is it for?
          <textarea className={input} rows={2} value={form.targetAudience} onChange={(e) => change('targetAudience', e.target.value)} />
        </label>
        <label className={label}>
          What main problem does it solve?
          <textarea className={input} rows={2} value={form.mainProblem} onChange={(e) => change('mainProblem', e.target.value)} />
        </label>
        <label className={label}>
          Benefits (one per line)
          <textarea className={input} rows={4} value={form.benefits} onChange={(e) => change('benefits', e.target.value)} />
        </label>
        <label className={label}>
          Features (one per line)
          <textarea className={input} rows={4} value={form.features} onChange={(e) => change('features', e.target.value)} />
        </label>
        <label className={label}>
          Pricing (optional)
          <input className={input} value={form.pricing} onChange={(e) => change('pricing', e.target.value)} />
        </label>
        <label className={label}>
          What should viewers do next?
          <input className={input} placeholder="For example: Start your free trial" value={form.callToAction} onChange={(e) => change('callToAction', e.target.value)} />
        </label>
        <label className={label}>
          Brand colours (optional, like #1a73e8, #ffffff)
          <input className={input} value={form.brandColours} onChange={(e) => change('brandColours', e.target.value)} />
        </label>
        <button onClick={() => void save()} disabled={busy !== '' || !dirty} className="rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
          {busy === 'save' ? 'Saving…' : 'Save'}
        </button>
      </section>

      <section className="mt-6 rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold">Screenshots, logo and photos</h2>
        <p className="mt-1 text-sm text-gray-600">
          PNG, JPG or WebP, up to 5 MB each. Do not upload passwords or private customer data. The AI sees the first four screenshots or photos
          when it studies your product.
        </p>
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {assets.map((a) => (
            <li key={a.id} className="text-xs">
              {a.url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.url} alt={a.fileName} className="h-24 w-full rounded border border-gray-200 object-cover" />
              )}
              <div className="mt-1 flex justify-between gap-1">
                <span className="truncate text-gray-500">{a.kind}</span>
                <button className="text-red-700 underline" onClick={() => void removeAsset(a.id)} disabled={busy !== ''}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {[
            ['screenshot', 'Add screenshots'],
            ['logo', 'Add logo'],
            ['photo', 'Add photos'],
          ].map(([kind, text]) => (
            <label key={kind} className="cursor-pointer rounded border border-gray-300 px-3 py-1.5">
              {text}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple={kind !== 'logo'}
                className="hidden"
                disabled={busy !== ''}
                onChange={(e) => {
                  void upload(e.target.files, kind);
                  e.target.value = '';
                }}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold">AI analysis</h2>
        <p className="mt-1 text-sm text-gray-600">
          The AI reads your description, your website and your screenshots, then suggests how to market the product. It costs {COST.productAnalysis} credits;
          they are returned if it fails.
        </p>
        <button onClick={() => void analyse()} disabled={busy !== ''} className="mt-3 rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy === 'analyse' ? 'Studying your product… (up to a minute)' : analysis ? 'Analyse again' : 'Analyse my product'}
        </button>

        {analysis && (
          <div className="mt-4 space-y-4 text-sm">
            {analysedAt && <p className="text-xs text-gray-500">Analysed {new Date(analysedAt).toLocaleString()}</p>}
            <div>
              <h3 className="font-semibold">What it is for</h3>
              <p>{analysis.purpose}</p>
              <p className="mt-1 text-gray-700">Customers: {analysis.customers}</p>
            </div>
            {[
              ['Problems it solves', analysis.problems],
              ['Benefits', analysis.benefits],
              ['Features', analysis.features],
              ['Message ideas', analysis.messages],
            ].map(([title, items]) =>
              (items as string[]).length > 0 ? (
                <div key={title as string}>
                  <h3 className="font-semibold">{title as string}</h3>
                  <ul className="list-disc pl-5">
                    {(items as string[]).map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </div>
              ) : null,
            )}
            {analysis.differentiation && (
              <div>
                <h3 className="font-semibold">What may set it apart</h3>
                <p>{analysis.differentiation}</p>
              </div>
            )}
            {analysis.contentIdeas.length > 0 && (
              <div>
                <h3 className="font-semibold">Videos worth making</h3>
                <ul className="mt-1 space-y-2">
                  {analysis.contentIdeas.map((c, i) => (
                    <li key={i} className="rounded border border-gray-200 p-3">
                      <div className="font-medium">{c.title}</div>
                      <div className="text-gray-600">{c.purpose}</div>
                    </li>
                  ))}
                </ul>
                <a href="/studio" className="mt-2 inline-block text-blue-700 underline">
                  Open the Content Studio
                </a>
              </div>
            )}
            {analysis.assumptions.length > 0 && (
              <div className="rounded bg-amber-50 p-3">
                <h3 className="font-semibold">Please check: the AI guessed these</h3>
                <ul className="list-disc pl-5">
                  {analysis.assumptions.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
            )}
            {analysis.questions.length > 0 && (
              <div>
                <h3 className="font-semibold">Questions that would help</h3>
                <ul className="list-disc pl-5">
                  {analysis.questions.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
            )}
            <button onClick={useAnalysis} className="rounded border border-gray-400 px-3 py-1.5">
              Fill empty profile fields from this analysis
            </button>
          </div>
        )}
      </section>

      <button onClick={() => void remove()} disabled={busy !== ''} className="mt-8 text-sm text-red-700 underline">
        Delete this product
      </button>
    </main>
  );
}

// SuspenseWrap: Next needs a Suspense around pages that read the address (useParams).
export default function ProductPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-gray-600">Loading…</main>}>
      <ProductPageInner />
    </Suspense>
  );
}
