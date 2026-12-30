// 19a studio page.tsx (the video studio, moved from /)
'use client';
import {useCallback, useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {Player} from '@remotion/player';
import {createClient} from '@/lib/supabase/client';
import {VideoFromPlan} from '@/remotion/VideoFromPlan';
import {
  dialogueDurationSec,
  planDurationInFrames,
  type CharacterLayer,
  type Layer,
  type Plan,
  type Scene,
} from '@/remotion/plan';
import {DEFAULT_MUSIC_VOLUME, MUSIC_TRACKS} from '@/lib/music';
import {MAX_CAST, NARRATOR_VOICES, voiceName} from '@/lib/style';
import {COST} from '@/lib/pricing';
import {FORMATS, formatOf, type VideoFormat} from '@/lib/format';

type VoiceResult = {id: string; audioPath: string; audioUrl: string; audioSec: number};
type ImageResult = {id: string; imagePath: string; imageUrl: string};
type PoseResult = {key: string; poseId: string; path: string; url: string};
type EpisodeRow = {id: string; title: string; updated_at: string};
type CharacterOption = {id: string; name: string; voice: string; imageUrl?: string};
type JobStatus = 'queued' | 'rendering' | 'done' | 'failed';
type ExportState = {status: JobStatus; progress: number};
type ExportPoll = ExportState & {error?: string | null; videoUrl?: string};
type Mode = 'explain' | 'product' | 'teach' | 'story';

const MAX_PHOTOS = 6;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

const isCharacterLayer = (l: Layer): l is CharacterLayer => l.type === 'character';

async function callApi<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(
    url,
    body === undefined
      ? undefined
      : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)},
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  // Credits may have been used or given back, so the credits counter should refresh.
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('credits-changed'));
  return data as T;
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export default function Home() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('explain');
  const [format, setFormat] = useState<VideoFormat>('landscape');
  const [idea, setIdea] = useState('');
  const [audience, setAudience] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [credits, setCredits] = useState<number | null>(null);
  const [characters, setCharacters] = useState<CharacterOption[]>([]);
  const [castIds, setCastIds] = useState<string[]>([]);
  const [narratorVoice, setNarratorVoice] = useState('alloy');
  const [stage, setStage] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [episodeId, setEpisodeId] = useState<string | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [voicing, setVoicing] = useState(false);
  const [imaging, setImaging] = useState(false);
  const [starting, setStarting] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<ExportState | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [error, setError] = useState('');

  const exporting = starting || job?.status === 'queued' || job?.status === 'rendering';
   // Exports run in the background, so they don't block the rest of the app.
  const busy = loading || voicing || imaging;

  const refreshList = useCallback(async () => {
    try {
      const d = await callApi<{episodes: EpisodeRow[]}>('/api/episodes');
      setEpisodes(d.episodes);
    } catch {
      // The list is a convenience; ignore failures here.
    }
  }, []);

  // Plain fetch on purpose: callApi would announce another change and loop.
  const refreshCredits = useCallback(async () => {
    try {
      const res = await fetch('/api/credits');
      const d = await res.json().catch(() => ({}));
      if (res.ok && typeof d.balance === 'number') setCredits(d.balance);
    } catch {
      // The counter just stays as it was.
    }
  }, []);

  useEffect(() => {
    void refreshCredits();
    window.addEventListener('credits-changed', refreshCredits);
    return () => window.removeEventListener('credits-changed', refreshCredits);
  }, [refreshCredits]);

  const refreshCharacters = useCallback(async () => {
    try {
      const d = await callApi<{characters: CharacterOption[]}>('/api/characters');
      setCharacters(d.characters);
    } catch {
      // Only needed for the teaching mode.
    }
  }, []);

  useEffect(() => {
    void refreshList();
    void refreshCharacters();
    // If an export is still running (for example after a page reload), pick it up again.
    void (async () => {
      try {
        const d = await callApi<{job: {id: string; status: JobStatus; progress: number} | null}>('/api/export');
        if (d.job) {
          setJobId(d.job.id);
          setJob({status: d.job.status, progress: d.job.progress});
        }
      } catch {
        // Nothing to resume.
      }
    })();
  }, [refreshList, refreshCharacters]);

  // 16a: a storyboard sent from the Scripts pages arrives as /studio?script=<id>. It becomes a saved video here.
  const scriptLoaded = useRef(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const scriptId = q.get('script');
    const walkId = q.get('walkthrough');
    if ((!scriptId && !walkId) || scriptLoaded.current) return;
    scriptLoaded.current = true;
    window.history.replaceState(null, '', '/studio');
    void (async () => {
      try {
        const d = await callApi<{plan: Plan}>(scriptId ? `/api/scripts/${scriptId}/plan` : `/api/walkthroughs/${walkId}/plan`);
        setPlan(d.plan);
        setFormat(formatOf(d.plan));
        setVideoUrl('');
        await saveEpisode(d.plan, null);
      } catch (e) {
        setError(message(e));
      }
    })();
  }, []);

  // Check on the export every two seconds until it finishes.
  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    let fails = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const s = await callApi<ExportPoll>(`/api/export/${jobId}`);
        if (cancelled) return;
        fails = 0;
        setJob({status: s.status, progress: s.progress});
        if (s.status === 'done') {
          setVideoUrl(s.videoUrl ?? '');
          return;
        }
        if (s.status === 'failed') {
          setError(s.error || 'Could not export the video. Please try again.');
          return;
        }
      } catch {
        fails += 1;
        if (fails >= 5) return;
      }
      if (!cancelled) timer = setTimeout(poll, 2000);
    }

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [jobId]);

  async function signOut() {
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }

  function updateScene(id: string, patch: Partial<Scene>) {
    setPlan((p) => (p ? {...p, scenes: p.scenes.map((x) => (x.id === id ? {...x, ...patch} : x))} : p));
  }

  // Changing what a character is doing means a new pose has to be drawn.
  function updatePose(sceneId: string, layerId: string, pose: string) {
    setPlan((p) =>
      p
        ? {
            ...p,
            scenes: p.scenes.map((s) =>
              s.id !== sceneId
                ? s
                : {
                    ...s,
                    layers: s.layers?.map((l) =>
                      l.type === 'character' && l.id === layerId
                        ? {...l, pose, poseId: undefined, path: undefined, url: undefined}
                        : l,
                    ),
                  },
            ),
          }
        : p,
    );
  }

  function toggleCast(id: string) {
    setCastIds((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      return cur.length >= MAX_CAST ? cur : [...cur, id];
    });
  }

  // Changing what a character says means the line has to be recorded again.
  function updateLine(sceneId: string, lineId: string, text: string) {
    setPlan((p) =>
      p
        ? {
            ...p,
            scenes: p.scenes.map((s) =>
              s.id !== sceneId
                ? s
                : {
                    ...s,
                    dialogue: s.dialogue?.map((l) =>
                      l.id === lineId
                        ? {...l, text, audioPath: undefined, audioUrl: undefined, audioSec: undefined}
                        : l,
                    ),
                  },
            ),
          }
        : p,
    );
  }

  async function saveEpisode(p: Plan, id: string | null): Promise<string | null> {
    try {
      const d = await callApi<{id: string}>('/api/episodes', {id: id ?? undefined, title: p.title, plan: p});
      setEpisodeId(d.id);
      void refreshList();
      return d.id;
    } catch (e) {
      setError('Your video could not be saved: ' + message(e));
      return id;
    }
  }

  function startOver() {
    setLoading(true);
    setError('');
    setPlan(null);
    setEpisodeId(null);
    setVideoUrl('');
  }

  async function create() {
    startOver();
    try {
      const data = await callApi<{plan: Plan}>('/api/plan', {idea, audience: audience || undefined, format});
      setPlan(data.plan);
      await saveEpisode(data.plan, null);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }

  async function createTeacher() {
    startOver();
    setStage('Planning your episode with your characters…');
    try {
      const data = await callApi<{plan: Plan}>('/api/plan/teacher', {
        characterIds: castIds,
        narratorVoice,
        idea,
        audience: audience || undefined,
        format,
      });
      setPlan(data.plan);
      await saveEpisode(data.plan, null);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
      setStage('');
    }
  }

  async function createStory() {
    startOver();
    setStage('Writing your story with your characters…');
    try {
      const data = await callApi<{plan: Plan}>('/api/plan/story', {
        characterIds: castIds,
        narratorVoice,
        idea,
        audience: audience || undefined,
        format,
      });
      setPlan(data.plan);
      await saveEpisode(data.plan, null);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
      setStage('');
    }
  }

  function chooseFiles(list: FileList | null) {
    setError('');
    let chosen = Array.from(list ?? []);
    if (chosen.length > MAX_PHOTOS) {
      setError(`Please choose up to ${MAX_PHOTOS} photos. I kept the first ${MAX_PHOTOS}.`);
      chosen = chosen.slice(0, MAX_PHOTOS);
    }
    const tooBig = chosen.find((f) => f.size > MAX_PHOTO_BYTES);
    if (tooBig) {
      setError(`"${tooBig.name}" is larger than 8 MB. Please choose a smaller photo.`);
      return;
    }
    setFiles(chosen);
  }

  async function createProduct() {
    startOver();
    try {
      const paths: string[] = [];
      for (let i = 0; i < files.length; i++) {
        setStage(`Uploading photo ${i + 1} of ${files.length}…`);
        const form = new FormData();
        form.append('file', files[i]);
        const res = await fetch('/api/upload', {method: 'POST', body: form});
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not upload a photo.');
        paths.push(data.path as string);
      }
      setStage('Looking at your photos and planning your video…');
      const data = await callApi<{plan: Plan}>('/api/plan/product', {description, photos: paths, format});
      setPlan(data.plan);
      await saveEpisode(data.plan, null);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
      setStage('');
    }
  }

  async function openEpisode(id: string) {
    setError('');
    setVideoUrl('');
    try {
      const d = await callApi<{episode: {id: string; title: string; plan: Plan}}>(`/api/episodes/${id}`);
      setPlan(d.episode.plan);
      setEpisodeId(d.episode.id);
    } catch (e) {
      setError(message(e));
    }
  }

  async function addVoice() {
    if (!plan) return;
    const todo = plan.scenes.filter((s) => !s.audioPath);
    if (todo.length === 0) {
      setError("Every scene already has narration. Edit a scene's text if you want to record it again.");
      return;
    }
    setVoicing(true);
    setError('');
    try {
      const data = await callApi<{scenes: VoiceResult[]}>('/api/voice', {
        scenes: todo.map((s) => ({id: s.id, narration: s.narration})),
        voice: plan.narratorVoice,
      });
      const byId = new Map(data.scenes.map((s) => [s.id, s] as const));
      const next: Plan = {
        ...plan,
        scenes: plan.scenes.map((s) => {
          const a = byId.get(s.id);
          return a
            ? {
                ...s,
                audioPath: a.audioPath,
                audioUrl: a.audioUrl,
                durationSec: Math.ceil((a.audioSec + 0.8) * 10) / 10,
              }
            : s;
        }),
      };
      setPlan(next);
      await saveEpisode(next, episodeId);
    } catch (e) {
      setError(message(e));
    } finally {
      setVoicing(false);
    }
  }

  // Story mode: records every spoken line in its own character's voice.
  async function addDialogueVoices() {
    if (!plan) return;
    const todo = plan.scenes.flatMap((s) => (s.dialogue ?? []).filter((l) => !l.audioPath));
    if (todo.length === 0) {
      setError("Every line already has a voice. Edit a line's text if you want to record it again.");
      return;
    }
    setVoicing(true);
    setError('');
    let current = plan;
    try {
      for (let i = 0; i < todo.length; i += 8) {
        const chunk = todo.slice(i, i + 8);
        const d = await callApi<{lines: VoiceResult[]}>('/api/voice', {
          lines: chunk.map((l) => ({id: l.id, text: l.text, voice: l.voice, emotion: l.emotion, age: l.voiceAge})),
        });
        const byId = new Map(d.lines.map((x) => [x.id, x] as const));
        current = {
          ...current,
          scenes: current.scenes.map((s) =>
            s.dialogue
              ? {
                  ...s,
                  dialogue: s.dialogue.map((l) => {
                    const a = byId.get(l.id);
                    return a ? {...l, audioPath: a.audioPath, audioUrl: a.audioUrl, audioSec: a.audioSec} : l;
                  }),
                }
              : s,
          ),
        };
        setPlan(current);
      }
      // Each scene lasts as long as its spoken lines.
      current = {
        ...current,
        scenes: current.scenes.map((s) =>
          s.dialogue && s.dialogue.length > 0 && s.dialogue.every((l) => typeof l.audioSec === 'number')
            ? {...s, durationSec: dialogueDurationSec(s.dialogue)}
            : s,
        ),
      };
      setPlan(current);
    } catch (e) {
      setError(message(e));
    } finally {
      setVoicing(false);
      await saveEpisode(current, episodeId);
    }
  }

  // Draws a picture for every scene that has none (and is not using one of your own photos).
  async function runImages(p: Plan): Promise<{plan: Plan; failed: string[]}> {
    const todo = p.scenes.filter((s) => !s.imagePath && !s.layers?.some((l) => l.type === 'image'));
    if (todo.length === 0) return {plan: p, failed: []};
    const data = await callApi<{scenes: ImageResult[]; failed: {id: string; reason: string}[]}>('/api/images', {
      scenes: todo.map((s) => ({id: s.id, visualIdea: s.visualIdea})),
      backgroundOnly: p.starter === 'teacher' || p.starter === 'story',
      format: formatOf(p),
    });
    const byId = new Map(data.scenes.map((s) => [s.id, s] as const));
    const next: Plan = {
      ...p,
      scenes: p.scenes.map((s) => {
        const a = byId.get(s.id);
        return a ? {...s, imagePath: a.imagePath, imageUrl: a.imageUrl} : s;
      }),
    };
    return {plan: next, failed: data.failed.map((f) => f.id)};
  }

  // Draws every character pose that has not been drawn yet.
  async function runPoses(p: Plan): Promise<{plan: Plan; failedLayers: string[]}> {
    const pending = p.scenes.flatMap((s) => (s.layers ?? []).filter(isCharacterLayer).filter((l) => !l.path));
    if (pending.length === 0) return {plan: p, failedLayers: []};

    // The same pose of the same character is only drawn once.
    const groups = new Map<string, {key: string; characterId: string; description: string}>();
    const layerKey = new Map<string, string>();
    for (const l of pending) {
      const gk = `${l.characterId}|${l.pose.trim().toLowerCase()}`;
      let g = groups.get(gk);
      if (!g) {
        g = {key: `k${groups.size + 1}`, characterId: l.characterId, description: l.pose.trim()};
        groups.set(gk, g);
      }
      layerKey.set(l.id, g.key);
    }

    const list = [...groups.values()];
    const results = new Map<string, PoseResult>();
    let lastError = '';
    for (let i = 0; i < list.length; i += 4) {
      const chunk = list.slice(i, i + 4);
      try {
        const d = await callApi<{poses: PoseResult[]}>('/api/poses', {requests: chunk});
        for (const r of d.poses) results.set(r.key, r);
      } catch (e) {
        lastError = message(e);
      }
    }
    if (results.size === 0 && lastError) throw new Error(lastError);

    const next: Plan = {
      ...p,
      scenes: p.scenes.map((s) => ({
        ...s,
        layers: s.layers?.map((l) => {
          if (l.type !== 'character' || l.path) return l;
          const key = layerKey.get(l.id);
          const r = key ? results.get(key) : undefined;
          return r ? {...l, poseId: r.poseId, path: r.path, url: r.url} : l;
        }),
      })),
    };
    const failedLayers = pending.filter((l) => !results.has(layerKey.get(l.id) ?? '')).map((l) => l.id);
    return {plan: next, failedLayers};
  }

  async function addImages() {
    if (!plan) return;
    if (!plan.scenes.some((s) => !s.imagePath && !s.layers?.some((l) => l.type === 'image'))) {
      setError('Every scene already has a picture.');
      return;
    }
    setImaging(true);
    setError('');
    try {
      const r = await runImages(plan);
      setPlan(r.plan);
      await saveEpisode(r.plan, episodeId);
      if (r.failed.length > 0) {
        const names = r.failed.map((id) => `Scene ${plan.scenes.findIndex((s) => s.id === id) + 1}`).join(', ');
        setError(
          `${names}: the picture was declined by the safety filter. Change that scene's picture idea below and press "Add pictures" again.`,
        );
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setImaging(false);
    }
  }

  // Teaching mode: draws the backgrounds and any new character poses in one go.
  async function makeVisuals() {
    if (!plan) return;
    setImaging(true);
    setError('');
    let current = plan;
    const problems: string[] = [];
    try {
      const a = await runImages(current);
      current = a.plan;
      if (a.failed.length > 0) {
        const names = a.failed.map((id) => `Scene ${plan.scenes.findIndex((s) => s.id === id) + 1}`).join(', ');
        problems.push(`${names}: the background was declined. Change its background idea and try again.`);
      }
      const b = await runPoses(current);
      current = b.plan;
      if (b.failedLayers.length > 0) {
        const names = b.failedLayers
          .map((lid) => {
            const idx = plan.scenes.findIndex((s) => s.layers?.some((l) => l.id === lid));
            return `Scene ${idx + 1}`;
          })
          .join(', ');
        problems.push(`${names}: a character pose could not be drawn. Change the pose description and try again.`);
      }
    } catch (e) {
      problems.push(message(e));
    } finally {
      setPlan(current);
      await saveEpisode(current, episodeId);
      if (problems.length > 0) setError(problems.join(' '));
      setImaging(false);
    }
  }

  async function exportVideo() {
    if (!plan) return;
    if (plan.scenes.some((s) => s.layers?.some((l) => l.type === 'character' && !l.path))) {
      setError('Some characters have not been drawn yet. Press "Draw backgrounds and characters" first.');
      return;
    }
    if (plan.scenes.some((s) => s.dialogue?.some((l) => !l.audioPath))) {
      setError('Some lines have no voice yet. Press "Add voices" first.');
      return;
    }
    setStarting(true);
    setError('');
    setVideoUrl('');
    try {
      const data = await callApi<{jobId: string}>('/api/export', {plan});
      setJob({status: 'queued', progress: 0});
      setJobId(data.jobId);
    } catch (e) {
      setError(message(e));
    } finally {
      setStarting(false);
    }
  }

  async function downloadVideo() {
    if (!jobId) return;
    setError('');
    try {
      const s = await callApi<ExportPoll>(`/api/export/${jobId}`);
      if (!s.videoUrl) throw new Error('The video is not ready yet.');
      window.location.href = s.videoUrl;
    } catch (e) {
      setError(message(e));
    }
  }

      async function cancelExport() {
    if (!jobId) return;
    setError('');
    try {
      const res = await fetch(`/api/export/${jobId}`, {method: 'DELETE'});
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not cancel the export.');
      const s = await callApi<ExportPoll>(`/api/export/${jobId}`);
      setJob({status: s.status, progress: s.progress});
      if (s.status === 'failed') setError(s.error || 'Export cancelled.');
    } catch (e) {
      setError(message(e));
    }
  }
  const isProductVideo = plan?.starter === 'business';
  const isTeacherVideo = plan?.starter === 'teacher';
  const isStoryVideo = plan?.starter === 'story';

  const modeButton = (m: Mode, label: string) => (
    <button
      className={`rounded px-4 py-2 font-semibold ${mode === m ? 'bg-blue-600 text-white' : 'border'}`}
      disabled={busy}
      onClick={() => setMode(m)}
    >
      {label}
    </button>
  );

  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-3xl font-bold">Imanovera</h1>
      <button className="text-sm text-gray-600 underline" onClick={signOut}>
        Sign out
      </button>
      <a className="ml-4 text-sm text-blue-700 underline" href="/characters">
        My characters
      </a>
      <span className="ml-4 rounded bg-yellow-100 px-2 py-0.5 text-sm font-semibold">
        Credits: {credits ?? '…'}
      </span>
      <a className="ml-2 text-sm text-blue-700 underline" href="/billing">
        Get credits
      </a>
      <p className="mt-1 text-gray-600">Tell me your video idea and I will plan it with you.</p>
      <p className="mt-1 text-xs text-gray-500">
        What things cost: a plan {COST.plan} credits · each picture {COST.picture} · a new pose {COST.pose} · voices{' '}
        {COST.voiceScene} per scene (stories: 1 per {COST.voiceLinesPerCredit} lines) · export {COST.export}. Failed
        actions are refunded.
      </p>

      {episodes.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-semibold">My videos</h2>
          <ul className="mt-2 space-y-1">
            {episodes.map((ep) => (
              <li key={ep.id}>
                <button
                  className={`underline ${ep.id === episodeId ? 'font-semibold text-blue-800' : 'text-blue-700'}`}
                  onClick={() => openEpisode(ep.id)}
                >
                  {ep.title}
                </button>
                <span className="ml-2 text-sm text-gray-500">{new Date(ep.updated_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {modeButton('explain', 'Explain an idea')}
        {modeButton('teach', 'Teach with my characters')}
        {modeButton('story', 'Tell a story')}
        {modeButton('product', 'Promote my product')}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Video shape:</span>
        {(['landscape', 'portrait', 'square'] as const).map((f) => (
          <button
            key={f}
            className={`rounded px-3 py-1.5 font-semibold ${format === f ? 'bg-blue-600 text-white' : 'border'}`}
            disabled={busy}
            onClick={() => setFormat(f)}
          >
            {FORMATS[f].label}
          </button>
        ))}
        <span className="text-gray-600">{FORMATS[format].hint}</span>
      </div>

      {mode === 'explain' && (
        <>
          <textarea
            className="mt-4 w-full rounded border p-3"
            rows={4}
            placeholder="Example: Explain where rain comes from"
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
          />
          <input
            className="mt-3 w-full rounded border p-3"
            placeholder="Who is it for? Example: 10-year-old students"
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
          />
          <button
            className="mt-4 rounded bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50"
            disabled={busy || idea.trim().length < 10}
            onClick={create}
          >
            {loading ? 'Planning your video…' : 'Create my plan'}
          </button>
        </>
      )}

      {(mode === 'teach' || mode === 'story') && (
        <>
          {characters.length === 0 ? (
            <p className="mt-4 text-gray-700">
              To {mode === 'story' ? 'tell a story' : 'teach'} with characters, you first need at least one character.{' '}
              <a className="text-blue-700 underline" href="/characters">
                Create a character
              </a>
            </p>
          ) : (
            <>
              <p className="mt-4 text-sm text-gray-700">
                Choose the characters for this episode (up to {MAX_CAST}). {castIds.length} chosen.{' '}
                <a className="text-blue-700 underline" href="/characters">
                  Manage characters
                </a>
              </p>
              <div className="mt-2 flex flex-wrap gap-3">
                {characters.map((c) => {
                  const on = castIds.includes(c.id);
                  const locked = !on && castIds.length >= MAX_CAST;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={busy || locked}
                      onClick={() => toggleCast(c.id)}
                      className={`w-28 rounded border-2 p-1 text-center disabled:opacity-40 ${
                        on ? 'border-blue-600 bg-blue-50' : 'border-gray-200'
                      }`}
                    >
                      <div className="flex h-20 items-center justify-center rounded bg-gray-200">
                        {c.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.imageUrl} alt={c.name} className="h-full w-full object-contain" />
                        )}
                      </div>
                      <div className="mt-1 text-sm font-semibold">
                        {on ? '✓ ' : ''}
                        {c.name}
                      </div>
                    </button>
                  );
                })}
              </div>
              <label className="mt-3 block text-sm text-gray-700">
                Narrator voice
                <select
                  className="ml-2 rounded border p-1"
                  value={narratorVoice}
                  onChange={(e) => setNarratorVoice(e.target.value)}
                >
                  {NARRATOR_VOICES.map((v) => (
                    <option key={v} value={v}>
                      {voiceName(v)}
                    </option>
                  ))}
                </select>
              </label>
              <textarea
                className="mt-3 w-full rounded border p-3"
                rows={4}
                placeholder={
                  mode === 'story'
                    ? 'What is the story about? Example: Mr. Kamau and John find a lost puppy and help it get home'
                    : 'What is this episode about? Example: How banks keep your savings safe'
                }
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
              />
              <input
                className="mt-3 w-full rounded border p-3"
                placeholder={
                  mode === 'story'
                    ? 'Who is it for? Example: children aged 5 to 7'
                    : 'Who is it for? Example: adults new to saving'
                }
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
              />
              <button
                className="mt-4 rounded bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50"
                disabled={busy || idea.trim().length < 10 || castIds.length === 0}
                onClick={mode === 'story' ? createStory : createTeacher}
              >
                {loading
                  ? stage || 'Planning your episode…'
                  : mode === 'story'
                    ? 'Write my story'
                    : 'Create my episode plan'}
              </button>
            </>
          )}
        </>
      )}

      {mode === 'product' && (
        <>
          <textarea
            className="mt-4 w-full rounded border p-3"
            rows={4}
            maxLength={1000}
            placeholder="Describe your business and what you sell. Example: Handmade leather bags made in Nairobi. Free delivery within the city."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <label className="mt-3 block text-sm text-gray-700">
            Choose 1 to {MAX_PHOTOS} photos of your products (JPG, PNG or WebP, up to 8 MB each). Only upload photos
            you own or have permission to use.
            <input
              className="mt-1 block w-full"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => chooseFiles(e.target.files)}
            />
          </label>
          {files.length > 0 && (
            <p className="mt-2 text-sm text-gray-600">
              {files.length} photo{files.length === 1 ? '' : 's'} selected: {files.map((f) => f.name).join(', ')}
            </p>
          )}
          <button
            className="mt-4 rounded bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50"
            disabled={busy || description.trim().length < 10 || files.length === 0}
            onClick={createProduct}
          >
            {loading ? stage || 'Planning your video…' : 'Create my product video'}
          </button>
        </>
      )}

      {error && <p className="mt-4 text-red-600">{error}</p>}

      {exporting && (
        <div className="mt-4">
          <div className="h-3 w-full overflow-hidden rounded bg-gray-200">
            <div className="h-3 bg-orange-600 transition-all" style={{width: `${job?.progress ?? 0}%`}} />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {job?.status === 'rendering' ? `Exporting… ${job.progress}%` : 'Getting ready to export…'} You can close
            this page and come back; the export keeps going.
          </p>
                    <button className="mt-1 text-sm text-red-600 underline" onClick={cancelExport}>
            Cancel export
          </button>
        </div>
      )}

      {plan && (
        <section className="mt-8">
          <h2 className="text-2xl font-semibold">{plan.title}</h2>
          <Player
            component={VideoFromPlan}
            inputProps={{plan}}
            durationInFrames={planDurationInFrames(plan)}
            fps={plan.fps}
            compositionWidth={plan.width}
            compositionHeight={plan.height}
            controls
            acknowledgeRemotionLicense
            style={{
              width: '100%',
              maxWidth: plan.height > plan.width ? 340 : plan.height === plan.width ? 480 : undefined,
              marginTop: 16,
              marginLeft: 'auto',
              marginRight: 'auto',
              borderRadius: 12,
            }}
          />
          <button
            className="mt-3 rounded bg-green-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
            disabled={busy}
            onClick={isStoryVideo ? addDialogueVoices : addVoice}
          >
            {voicing ? 'Recording…' : isStoryVideo ? 'Add voices' : 'Add narration'}
          </button>
          {(isTeacherVideo || isStoryVideo) && (
            <button
              className="ml-3 mt-3 rounded bg-purple-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
              disabled={busy}
              onClick={makeVisuals}
            >
              {imaging ? 'Drawing… (a minute or two)' : 'Draw backgrounds and characters'}
            </button>
          )}
          {!isProductVideo && !isTeacherVideo && !isStoryVideo && (
            <button
              className="ml-3 mt-3 rounded bg-purple-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
              disabled={busy}
              onClick={addImages}
            >
              {imaging ? 'Drawing pictures…' : 'Add pictures'}
            </button>
          )}
          <button
            className="ml-3 mt-3 rounded bg-orange-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
            disabled={busy || exporting}
            onClick={exportVideo}
          >
            {exporting ? 'Exporting…' : 'Export MP4'}
          </button>
          {videoUrl && (
            <p className="mt-3">
              <button className="font-semibold text-blue-700 underline" onClick={downloadVideo}>
                Download your video
              </button>
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-6 text-sm text-gray-700">
            <label>
              Music
              <select
                className="ml-2 rounded border p-1"
                value={plan.music?.trackId ?? ''}
                onChange={(e) => {
                  const id = e.target.value;
                  const next: Plan = {...plan, music: id ? {trackId: id, volume: DEFAULT_MUSIC_VOLUME} : undefined};
                  setPlan(next);
                  void saveEpisode(next, episodeId);
                }}
              >
                <option value="">Off</option>
                {MUSIC_TRACKS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.mood})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Video shape
              <select
                className="ml-2 rounded border p-1"
                value={formatOf(plan)}
                disabled={busy || exporting}
                onChange={(e) => {
                  const f = e.target.value as VideoFormat;
                  const next: Plan = {...plan, width: FORMATS[f].width, height: FORMATS[f].height};
                  setPlan(next);
                  setFormat(f);
                  void saveEpisode(next, episodeId);
                }}
              >
                {(['landscape', 'portrait', 'square'] as const).map((f) => (
                  <option key={f} value={f}>
                    {FORMATS[f].label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                className="mr-2"
                checked={plan.captions !== false}
                onChange={(e) => {
                  const next: Plan = {...plan, captions: e.target.checked};
                  setPlan(next);
                  void saveEpisode(next, episodeId);
                }}
              />
              Show captions
            </label>
          </div>

          <ol className="mt-6 space-y-3">
            {plan.scenes.map((s, i) => {
              const photo = s.layers?.find((l) => l.type === 'image' && l.url);
              const photoUrl = photo && photo.type === 'image' ? photo.url : undefined;
              const characters = (s.layers ?? []).filter(isCharacterLayer);
              return (
                <li key={s.id} className="rounded border p-4">
                  <div className="flex gap-3">
                    {photoUrl && photo?.type === 'image' && photo.video ? (
                      <video src={`${photoUrl}#t=${photo.video.startSec}`} muted preload="metadata" className="h-20 w-28 flex-none rounded object-cover" />
                    ) : (
                      photoUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photoUrl} alt="" className="h-20 w-28 flex-none rounded object-cover" />
                      )
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">
                        Scene {i + 1} ({s.durationSec}s)
                        {(s.dialogue && s.dialogue.length > 0 ? s.dialogue.every((l) => l.audioPath) : s.audioPath)
                          ? ''
                          : ' · no voice yet'}
                      </div>
                      <input
                        className="mt-1 w-full rounded border p-1 font-semibold"
                        value={s.title}
                        maxLength={80}
                        onChange={(e) => updateScene(s.id, {title: e.target.value})}
                        onBlur={() => void saveEpisode(plan, episodeId)}
                      />
                      <label className="mt-1 block text-xs text-gray-500">
                        Picture movement
                        <select
                          className="ml-2 rounded border p-1 text-sm text-gray-800"
                          value={s.motion ?? ''}
                          onChange={(e) => {
                            const motion = (e.target.value || undefined) as Scene['motion'];
                            const next: Plan = {...plan, scenes: plan.scenes.map((x) => (x.id === s.id ? {...x, motion} : x))};
                            setPlan(next);
                            void saveEpisode(next, episodeId);
                          }}
                        >
                          <option value="">Gentle zoom (default)</option>
                          <option value="none">Still</option>
                          <option value="zoom-in">Zoom in</option>
                          <option value="zoom-out">Zoom out</option>
                          <option value="pan-left">Pan left</option>
                          <option value="pan-right">Pan right</option>
                        </select>
                      </label>
                      {s.dialogue && s.dialogue.length > 0 ? (
                        s.dialogue.map((l) => (
                          <label key={l.id} className="mt-1 block text-xs text-gray-500">
                            {l.speakerName} · {l.voice}
                            {l.voiceAge === 'child' ? ' (child)' : ''}
                            {l.emotion ? `, ${l.emotion}` : ''}
                            {l.audioPath ? '' : ' · no voice yet'}
                            <input
                              className="w-full rounded border p-1 text-sm text-gray-800"
                              value={l.text}
                              maxLength={250}
                              onChange={(e) => updateLine(s.id, l.id, e.target.value)}
                              onBlur={() => void saveEpisode(plan, episodeId)}
                            />
                          </label>
                        ))
                      ) : (
                        <textarea
                          className="mt-1 w-full rounded border p-1 text-sm"
                          rows={3}
                          maxLength={500}
                          value={s.narration}
                          onChange={(e) =>
                            updateScene(s.id, {narration: e.target.value, audioPath: undefined, audioUrl: undefined})
                          }
                          onBlur={() => void saveEpisode(plan, episodeId)}
                        />
                      )}
                      {!photoUrl && (
                        <label className="mt-1 block text-xs text-gray-500">
                          {isTeacherVideo || isStoryVideo ? 'Background' : 'Picture idea'}
                          <input
                            className="w-full rounded border p-1 text-sm text-gray-700"
                            value={s.visualIdea}
                            onChange={(e) =>
                              updateScene(s.id, {visualIdea: e.target.value, imagePath: undefined, imageUrl: undefined})
                            }
                            onBlur={() => void saveEpisode(plan, episodeId)}
                          />
                        </label>
                      )}
                      {characters.map((c) => (
                        <label key={c.id} className="mt-1 block text-xs text-gray-500">
                          {c.characterName} · {c.path ? 'ready' : 'to be drawn'}
                          <input
                            className="w-full rounded border p-1 text-sm text-gray-700"
                            value={c.pose}
                            maxLength={200}
                            onChange={(e) => updatePose(s.id, c.id, e.target.value)}
                            onBlur={() => void saveEpisode(plan, episodeId)}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </main>
  );
}