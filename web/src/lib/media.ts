// 19a media.ts
// 8a media.ts
import type {SupabaseClient} from '@supabase/supabase-js';

const BUCKET = 'assets';

type Obj = Record<string, unknown>;

// Every saved file a plan uses: narration, dialogue, pictures, photos and characters.
export function collectPaths(plan: Obj): string[] {
  const scenes = plan.scenes;
  if (!Array.isArray(scenes)) return [];
  const paths = new Set<string>();
  for (const s of scenes as Obj[]) {
    if (typeof s.audioPath === 'string') paths.add(s.audioPath);
    if (typeof s.imagePath === 'string') paths.add(s.imagePath);
    if (Array.isArray(s.layers)) {
      for (const l of s.layers as Obj[]) {
        if (typeof l.path === 'string') paths.add(l.path);
      }
    }
    if (Array.isArray(s.dialogue)) {
      for (const d of s.dialogue as Obj[]) {
        if (typeof d.audioPath === 'string') paths.add(d.audioPath);
      }
    }
  }
  return [...paths];
}

// Screen recordings live in their own bucket; their paths look like <user id>/recordings/<id>.mp4.
const RECORDINGS_BUCKET = 'recordings';
const isRecording = (p: string) => /^[^/]+\/recordings\//.test(p);

export async function signPaths(supabase: SupabaseClient, paths: string[], expiresIn = 3600) {
  const urls = new Map<string, string>();
  if (paths.length === 0) return urls;
  const groups: [string, string[]][] = [
    [BUCKET, paths.filter((p) => !isRecording(p))],
    [RECORDINGS_BUCKET, paths.filter(isRecording)],
  ];
  for (const [bucket, list] of groups) {
    if (list.length === 0) continue;
    const {data} = await supabase.storage.from(bucket).createSignedUrls(list, expiresIn);
    for (const item of data ?? []) {
      if (item.path && !item.error && item.signedUrl) urls.set(item.path, item.signedUrl);
    }
  }
  return urls;
}

export function stripUrls(plan: Obj): Obj {
  const scenes = plan.scenes;
  if (!Array.isArray(scenes)) return plan;
  return {
    ...plan,
    scenes: (scenes as Obj[]).map((s) => {
      const copy: Obj = {...s};
      delete copy.audioUrl;
      delete copy.imageUrl;
      if (Array.isArray(copy.layers)) {
        copy.layers = (copy.layers as Obj[]).map((l) => {
          const layer: Obj = {...l};
          delete layer.url;
          return layer;
        });
      }
      if (Array.isArray(copy.dialogue)) {
        copy.dialogue = (copy.dialogue as Obj[]).map((d) => {
          const line: Obj = {...d};
          delete line.audioUrl;
          return line;
        });
      }
      return copy;
    }),
  };
}

export async function signPlan(supabase: SupabaseClient, plan: Obj, expiresIn = 3600): Promise<Obj> {
  const scenes = plan.scenes;
  if (!Array.isArray(scenes)) return plan;
  const urls = await signPaths(supabase, collectPaths(plan), expiresIn);
  return {
    ...plan,
    scenes: (scenes as Obj[]).map((s) => {
      const withUrls: Obj = {
        ...s,
        audioUrl: typeof s.audioPath === 'string' ? urls.get(s.audioPath) : undefined,
        imageUrl: typeof s.imagePath === 'string' ? urls.get(s.imagePath) : undefined,
      };
      if (Array.isArray(s.layers)) {
        withUrls.layers = (s.layers as Obj[]).map((l) => ({
          ...l,
          url: typeof l.path === 'string' ? urls.get(l.path) : undefined,
        }));
      }
      if (Array.isArray(s.dialogue)) {
        withUrls.dialogue = (s.dialogue as Obj[]).map((d) => ({
          ...d,
          audioUrl: typeof d.audioPath === 'string' ? urls.get(d.audioPath) : undefined,
        }));
      }
      return withUrls;
    }),
  };
}
