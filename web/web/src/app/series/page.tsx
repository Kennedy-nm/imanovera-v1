// 8b series page.tsx
'use client';
import {useCallback, useEffect, useState} from 'react';
import {MAX_CHARACTERS, NARRATOR_VOICES} from '@/lib/style';

type Character = {id: string; name: string; description: string; voice: string; imageUrl?: string};
type Series = {id: string; name: string; narratorVoice: string; characters: Character[]};
type Candidate = {path: string; url?: string};

async function callApi<T>(url: string, body?: unknown, method?: 'DELETE' | 'PATCH'): Promise<T> {
  const res = await fetch(
    url,
    method === 'DELETE'
      ? {method: 'DELETE'}
      : body === undefined
        ? undefined
        : {
            method: method ?? 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(body),
          },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data as T;
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

function SeriesCard({series, onChanged}: {series: Series; onChanged: () => void}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [charVoice, setCharVoice] = useState('coral');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const full = series.characters.length >= MAX_CHARACTERS;

  async function draw() {
    setDrawing(true);
    setError('');
    try {
      const d = await callApi<{candidates: Candidate[]}>('/api/characters/candidates', {
        seriesId: series.id,
        description,
        discard: candidates.map((c) => c.path),
      });
      setCandidates(d.candidates);
    } catch (e) {
      setError(message(e));
    } finally {
      setDrawing(false);
    }
  }

  async function choose(c: Candidate) {
    if (name.trim().length === 0) {
      setError('Please give your character a name first.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await callApi('/api/characters', {
        seriesId: series.id,
        name,
        description,
        imagePath: c.path,
        voice: charVoice,
        discard: candidates.filter((x) => x.path !== c.path).map((x) => x.path),
      });
      setCandidates([]);
      setName('');
      setDescription('');
      onChanged();
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }

  async function changeVoice(id: string, voice: string) {
    setError('');
    try {
      await callApi(`/api/characters/${id}`, {voice}, 'PATCH');
      onChanged();
    } catch (e) {
      setError(message(e));
    }
  }

  async function removeCharacter(id: string) {
    if (!window.confirm('Remove this character and all its poses?')) return;
    try {
      await callApi(`/api/characters/${id}`, undefined, 'DELETE');
      onChanged();
    } catch (e) {
      setError(message(e));
    }
  }

  async function removeSeries() {
    if (!window.confirm(`Delete the series "${series.name}" and all its characters?`)) return;
    try {
      await callApi(`/api/series/${series.id}`, undefined, 'DELETE');
      onChanged();
    } catch (e) {
      setError(message(e));
    }
  }

  const busy = drawing || saving;

  return (
    <section className="mt-6 rounded border p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{series.name}</h2>
          <p className="text-sm text-gray-600">Narrator voice: {series.narratorVoice} · Style: flat cartoon</p>
        </div>
        <button className="text-sm text-red-600 underline" onClick={removeSeries} disabled={busy}>
          Delete series
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-4">
        {series.characters.length === 0 && <p className="text-sm text-gray-500">No characters yet.</p>}
        {series.characters.map((c) => (
          <div key={c.id} className="w-40">
            <div className="flex h-40 items-center justify-center rounded bg-gray-200">
              {c.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.imageUrl} alt={c.name} className="h-full w-full object-contain" />
              )}
            </div>
            <div className="mt-1 font-semibold">{c.name}</div>
            <label className="block text-xs text-gray-600">
              Voice
              <select
                className="ml-1 rounded border p-0.5"
                value={c.voice}
                disabled={busy}
                onChange={(e) => void changeVoice(c.id, e.target.value)}
              >
                {NARRATOR_VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <button className="text-xs text-red-600 underline" onClick={() => removeCharacter(c.id)} disabled={busy}>
              Remove
            </button>
          </div>
        ))}
      </div>

      {series.characters.length > 0 && (
        <p className="mt-4 space-x-4">
          <a className="font-semibold text-blue-700 underline" href={`/?series=${series.id}`}>
            Make a teaching episode →
          </a>
          <a className="font-semibold text-blue-700 underline" href={`/?series=${series.id}&mode=story`}>
            Tell a story →
          </a>
        </p>
      )}
      {full ? (
        <p className="mt-4 text-sm text-gray-600">This series has the maximum of {MAX_CHARACTERS} characters.</p>
      ) : (
        <div className="mt-5 border-t pt-4">
          <h3 className="font-semibold">Add a character</h3>
          <input
            className="mt-2 w-full rounded border p-2"
            placeholder="Name. Example: Mr. Kamau"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <textarea
            className="mt-2 w-full rounded border p-2"
            rows={3}
            maxLength={500}
            placeholder="What does the character look like? Example: a warm, smiling teacher in his forties, short black hair, round glasses, orange sweater, dark blue trousers."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <label className="mt-2 block text-sm text-gray-700">
            Voice of this character
            <select
              className="ml-2 rounded border p-1"
              value={charVoice}
              onChange={(e) => setCharVoice(e.target.value)}
            >
              {NARRATOR_VOICES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button
            className="mt-2 rounded bg-purple-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
            disabled={busy || description.trim().length < 10}
            onClick={draw}
          >
            {drawing ? 'Drawing 3 options… (about 20 seconds)' : candidates.length > 0 ? 'Draw 3 new options' : 'Draw 3 options'}
          </button>

          {candidates.length > 0 && (
            <div className="mt-4">
              <p className="text-sm text-gray-700">Pick the one you like. This will be your character in every episode.</p>
              <div className="mt-2 flex flex-wrap gap-4">
                {candidates.map((c) => (
                  <div key={c.path} className="w-44">
                    <div className="flex h-44 items-center justify-center rounded bg-gray-200">
                      {c.url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.url} alt="Character option" className="h-full w-full object-contain" />
                      )}
                    </div>
                    <button
                      className="mt-1 w-full rounded bg-green-600 px-3 py-1 font-semibold text-white disabled:opacity-50"
                      disabled={busy}
                      onClick={() => choose(c)}
                    >
                      {saving ? 'Saving…' : 'Use this one'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {error && <p className="mt-3 text-red-600">{error}</p>}
    </section>
  );
}

export default function SeriesPage() {
  const [series, setSeries] = useState<Series[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [voice, setVoice] = useState('alloy');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const d = await callApi<{series: Series[]}>('/api/series');
      setSeries(d.series);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function create() {
    setCreating(true);
    setError('');
    try {
      await callApi('/api/series', {name, narratorVoice: voice});
      setName('');
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl p-6">
      <a className="text-sm text-blue-700 underline" href="/">
        ← Back to my videos
      </a>
      <h1 className="mt-2 text-3xl font-bold">My series</h1>
      <p className="mt-1 text-gray-600">
        A series keeps the same characters, art style and narrator voice across all its episodes.
      </p>

      <div className="mt-6 rounded border p-4">
        <h2 className="font-semibold">Start a new series</h2>
        <input
          className="mt-2 w-full rounded border p-2"
          placeholder="Series name. Example: Money with Mr. Kamau"
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <label className="mt-2 block text-sm text-gray-700">
          Narrator voice
          <select
            className="ml-2 rounded border p-1"
            value={voice}
            onChange={(e) => setVoice(e.target.value)}
          >
            {NARRATOR_VOICES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <button
          className="mt-3 rounded bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
          disabled={creating || name.trim().length === 0}
          onClick={create}
        >
          {creating ? 'Creating…' : 'Create series'}
        </button>
      </div>

      {error && <p className="mt-4 text-red-600">{error}</p>}
      {loaded && series.length === 0 && <p className="mt-6 text-gray-500">You have no series yet.</p>}
      {series.map((s) => (
        <SeriesCard key={s.id} series={s} onChanged={() => void refresh()} />
      ))}
    </main>
  );
}