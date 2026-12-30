// 19a recordings.ts
// Shared by the recording API routes and the recording page. No secrets here.
import {z} from 'zod';
import {Focus} from '@/lib/walkthroughs';

export const MAX_RECORDING_BYTES = 50 * 1024 * 1024; // the free Supabase plan limit
export const MAX_RECORDING_SEC = 600;
export const MAX_FRAMES = 12;
export const MAX_FRAME_CHARS = 300_000; // about 220 KB of image per frame (12 frames stay under the 4.5 MB request limit)

export const MIME_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

export const UploadInput = z.object({
  productId: z.string().uuid(),
  fileName: z.string().trim().min(1).max(200),
  size: z.number().int().min(1).max(MAX_RECORDING_BYTES),
  mime: z.string().max(60),
});

export const AnalyzeInput = z.object({
  durationSec: z.number().min(2).max(MAX_RECORDING_SEC),
  frames: z
    .array(z.object({t: z.number().min(0).max(MAX_RECORDING_SEC), data: z.string().max(MAX_FRAME_CHARS)}))
    .min(2)
    .max(MAX_FRAMES),
  goal: z.string().trim().max(500).default(''),
  tone: z.enum(['friendly', 'professional', 'energetic', 'calm']).default('friendly'),
  language: z.string().trim().min(2).max(30).default('English'),
});

export const AiSegments = z.object({
  title: z.string().transform((s) => s.slice(0, 120)),
  segments: z
    .array(
      z.object({
        startSec: z.number(),
        endSec: z.number(),
        title: z.string().transform((s) => s.slice(0, 80)),
        narration: z.string().transform((s) => s.slice(0, 500)),
        highlight: z
          .object({x: z.number(), y: z.number(), w: z.number(), h: z.number(), label: z.string().transform((s) => s.slice(0, 60))})
          .nullable()
          .optional(),
      }),
    )
    .min(1)
    .max(14),
});

export const BuildInput = z.object({
  title: z.string().trim().min(1).max(120),
  format: z.enum(['landscape', 'portrait', 'square']).default('landscape'),
  tone: z.enum(['friendly', 'professional', 'energetic', 'calm']).default('friendly'),
  language: z.string().trim().min(2).max(30).default('English'),
  aspect: z.number().min(0.2).max(5),
  durationSec: z.number().min(1).max(MAX_RECORDING_SEC),
  steps: z
    .array(
      z.object({
        startSec: z.number().min(0),
        endSec: z.number().min(0),
        title: z.string().max(80),
        narration: z.string().max(500),
        focus: Focus.nullable(),
      }),
    )
    .min(1)
    .max(14),
});

export type SegmentSuggestion = {
  startSec: number;
  endSec: number;
  title: string;
  narration: string;
  focus: {x: number; y: number; w: number; h: number; label?: string} | null;
};
