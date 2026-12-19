// 9a characters page.tsx
'use client';
import {useCallback, useEffect, useState} from 'react';
import {MAX_CHARACTERS, NARRATOR_VOICES, VOICE_AGES, voiceName} from '@/lib/style';
import {COST} from '@/lib/pricing';

type Character = {id: string; name: string; description: string; voice: string; voiceAge: string; imageUrl?: string};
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

export default function CharactersPage() {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [voice, setVoice] = useState('coral');
  const [voiceAge, setVoiceAge] = useState('adult');
  const [listening, setListening] = useState('');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const full = characters.length >= MAX_CHARACTERS;
  const busy = drawing || saving;

  const refresh = useCallback(async () => {
    try {
      const d = await callApi<{characters: Character[]}>('/api/characters');
      setCharacters(d.characters);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function draw() {
    setDrawing(true);
    setError('');
    try {
      const d = await callApi<{candidates: Candidate[]}>('/api/characters/candidates', {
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
        name,
        description,
        imagePath: c.path,
        voice,
        voiceAge,
        discard: candidates.filter((x) => x.path !== c.path).map((x) => x.path),
      });
      setCandidates([]);
      setName('');
      setDescription('');
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }

  async function changeVoice(id: string, patch: {voice?: string; voiceAge?: string}) {
    setError('');
    try {
      await callApi(`/api/characters/${id}`, patch, 'PATCH');
      setCharacters((list) => list.map((c) => (c.id === id ? {...c, ...patch} : c)));
    } catch (e) {
      setError(message(e));
    }
  }

  // Plays a short sample of a voice.
  async function listen(key: string, v: string, age: string) {
    setListening(key);
    setError('');
    try {
      const res = await fetch('/api/voice/sample', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({voice: v, age}),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Could not play the sample.');
      }
      const url = URL.createObjectURL(await res.blob());
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch (e) {
      setError(message(e));
    } finally {
      setListening('');
    }
  }

  async function remove(id: string) {
    if (!window.confirm('Remove this character and all its poses?')) return;
    setError('');
    try {
      await callApi(`/api/characters/${id}`, undefined, 'DELETE');
      await refresh();
    } catch (e) {
      setError(message(e));
    }
  }

  return (
    <main className="mx-auto max-w-2xl p-6">
      <a className="text-sm text-blue-700 underline" href="/">
        ← Back to my videos
      </a>
      <h1 className="mt-2 text-3xl font-bold">My characters</h1>
      <p className="mt-1 text-gray-600">
        All your characters live here. When you make an episode, you choose which of them (up to 3) appear in it.
      </p>

      <div className="mt-6 flex flex-wrap gap-4">
        {loaded && characters.length === 0 && <p className="text-sm text-gray-500">You have no characters yet.</p>}
        {characters.map((c) => (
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
                className="ml-1 w-full rounded border p-0.5"
                value={c.voice}
                disabled={busy}
                onChange={(e) => void changeVoice(c.id, {voice: e.target.value})}
              >
                {NARRATOR_VOICES.map((v) => (
                  <option key={v} value={v}>
                    {voiceName(v)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-gray-600">
              Sounds like
              <select
                className="ml-1 rounded border p-0.5"
                value={c.voiceAge}
                disabled={busy}
                onChange={(e) => void changeVoice(c.id, {voiceAge: e.target.value})}
              >
                {VOICE_AGES.map((a) => (
                  <option key={a} value={a}>
                    {a === 'child' ? 'a child' : 'an adult'}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="text-xs text-blue-700 underline"
              disabled={busy || listening !== ''}
              onClick={() => void listen(c.id, c.voice, c.voiceAge)}
            >
              {listening === c.id ? 'Playing…' : '▶ Listen'}
            </button>
            <br />
            <button className="text-xs text-red-600 underline" onClick={() => void remove(c.id)} disabled={busy}>
              Remove
            </button>
          </div>
        ))}
      </div>

      {characters.length > 0 && (
        <p className="mt-4">
          <a className="font-semibold text-blue-700 underline" href="/">
            Make an episode with these characters →
          </a>
        </p>
      )}

      {full ? (
        <p className="mt-4 text-sm text-gray-600">You have the maximum of {MAX_CHARACTERS} characters.</p>
      ) : (
        <div className="mt-6 rounded border p-4">
          <h2 className="font-semibold">Add a character</h2>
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
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-gray-700">
            <label>
              Voice of this character
              <select className="ml-2 rounded border p-1" value={voice} onChange={(e) => setVoice(e.target.value)}>
                {NARRATOR_VOICES.map((v) => (
                  <option key={v} value={v}>
                    {voiceName(v)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sounds like
              <select
                className="ml-2 rounded border p-1"
                value={voiceAge}
                onChange={(e) => setVoiceAge(e.target.value)}
              >
                {VOICE_AGES.map((a) => (
                  <option key={a} value={a}>
                    {a === 'child' ? 'a child' : 'an adult'}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="text-blue-700 underline"
              disabled={listening !== ''}
              onClick={() => void listen('new', voice, voiceAge)}
            >
              {listening === 'new' ? 'Playing…' : '▶ Listen'}
            </button>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            The labels are approximate, so press Listen to hear a voice first. A child voice is an imitation, not a
            real child.
          </p>
          <button
            className="mt-2 rounded bg-purple-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
            disabled={busy || description.trim().length < 10}
            onClick={draw}
          >
            {drawing
              ? 'Drawing 3 options… (about 20 seconds)'
              : `${candidates.length > 0 ? 'Draw 3 new options' : 'Draw 3 options'} (${COST.characterOptions} credits)`}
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
                      onClick={() => void choose(c)}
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

      {error && <p className="mt-4 text-red-600">{error}</p>}
    </main>
  );
}
