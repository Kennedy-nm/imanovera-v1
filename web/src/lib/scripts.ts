// 17a scripts.ts
// Shared by the script API routes and the script pages. No secrets here.
import {z} from 'zod';

export const TONES = [
  {id: 'friendly', label: 'Friendly'},
  {id: 'professional', label: 'Professional'},
  {id: 'energetic', label: 'Energetic'},
  {id: 'calm', label: 'Calm and simple'},
] as const;

export const PLATFORMS = [
  {id: 'youtube', label: 'YouTube'},
  {id: 'shorts', label: 'YouTube Shorts / TikTok / Reels'},
  {id: 'instagram', label: 'Instagram'},
  {id: 'facebook', label: 'Facebook'},
  {id: 'linkedin', label: 'LinkedIn'},
] as const;

const clip = (n: number) => z.string().transform((s) => s.slice(0, n));

export const Section = z.object({
  id: z.string().min(1).max(20),
  label: z.string().trim().min(1).max(60),
  text: z.string().max(2500),
});
export type SectionT = z.infer<typeof Section>;

export const StoryScene = z.object({
  id: z.string().min(1).max(20),
  narration: z.string().max(1200),
  visual: z.string().max(600),
  animation: z.string().max(300),
  overlay: z.string().max(100),
  durationSec: z.number().min(3).max(20),
  audio: z.string().max(300),
});
export type StorySceneT = z.infer<typeof StoryScene>;

export const GenerateInput = z.object({
  productId: z.string().uuid(),
  recommendationId: z.string().uuid().optional(),
  title: z.string().trim().max(120).optional(),
  objective: z.string().trim().max(500).default(''),
  format: z.enum(['landscape', 'portrait', 'square']).default('landscape'),
  tone: z.enum(['friendly', 'professional', 'energetic', 'calm']).default('friendly'),
  platform: z.enum(['youtube', 'shorts', 'instagram', 'facebook', 'linkedin']).default('youtube'),
  language: z.string().trim().min(2).max(30).default('English'),
  targetSeconds: z.number().int().min(15).max(300).default(60),
});

export const ScriptPatch = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  sections: z.array(Section).min(1).max(12).optional(),
  storyboard: z.array(StoryScene).min(1).max(20).optional(),
  approveScript: z.boolean().optional(),
  approveStoryboard: z.boolean().optional(),
});

// What the AI returns.
export const AiSections = z.object({
  title: clip(120),
  sections: z.array(z.object({label: clip(60), text: clip(2500)})).min(1).max(10),
});
export const AiRevision = z.object({sections: z.array(z.object({id: z.string(), text: clip(2500)})).min(1).max(12)});
export const AiScenes = z.object({
  scenes: z
    .array(
      z.object({
        narration: clip(1200),
        visual: clip(600),
        animation: clip(300),
        overlay: clip(100),
        durationSec: z.number().transform((n) => Math.min(20, Math.max(3, n))),
        audio: clip(300),
      }),
    )
    .min(2)
    .max(16),
});

export type ScriptRow = {
  id: string;
  product_id: string;
  recommendation_id: string | null;
  title: string;
  format: 'landscape' | 'portrait' | 'square';
  tone: string;
  platform: string;
  language: string;
  target_seconds: number;
  sections: SectionT[];
  script_status: 'draft' | 'approved';
  storyboard: StorySceneT[] | null;
  storyboard_status: 'none' | 'draft' | 'approved';
  created_at: string;
  updated_at: string;
};

export const SCRIPT_COLUMNS =
  'id,product_id,recommendation_id,title,format,tone,platform,language,target_seconds,sections,script_status,storyboard,storyboard_status,created_at,updated_at';

export const scriptText = (sections: {label: string; text: string}[]) =>
  sections.map((s) => `${s.label}:\n${s.text}`).join('\n\n');

// Black or white text, whichever reads better on the background colour.
export function readableOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? '#111111' : '#ffffff';
}

// Picks a picture movement from the storyboard's free-text movement note.
export function motionFrom(note: string): 'none' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | undefined {
  const t = note.toLowerCase();
  if (/zoom\s*out|pull\s*back/.test(t)) return 'zoom-out';
  if (/zoom|push\s*in|close\s*up/.test(t)) return 'zoom-in';
  if (/pan\s*left|slide\s*left/.test(t)) return 'pan-left';
  if (/pan|slide|sweep/.test(t)) return 'pan-right';
  if (/still|static|no movement|none/.test(t)) return 'none';
  return undefined;
}
