// 19a walkthroughs.ts
// Shared by the walkthrough API routes and pages. No secrets here.
import {z} from 'zod';

export const MAX_SHOTS = 8;
export const MAX_STEPS = 14;

export const Focus = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0.02).max(1),
  h: z.number().min(0.02).max(1),
  label: z.string().max(60).optional(),
});
export type FocusT = z.infer<typeof Focus>;

export const Step = z.object({
  id: z.string().min(1).max(20),
  path: z.string().max(200),
  aspect: z.number().min(0.1).max(10),
  title: z.string().max(80),
  narration: z.string().max(500),
  durationSec: z.number().min(2).max(60),
  focus: Focus.nullable(),
  // Set when the step is a part of a screen recording.
  video: z.object({startSec: z.number().min(0).max(7200), endSec: z.number().min(0).max(7200)}).optional(),
});
export type StepT = z.infer<typeof Step>;

export const CreateInput = z.object({
  productId: z.string().uuid(),
  assetIds: z.array(z.string().uuid()).min(1).max(MAX_SHOTS),
  goal: z.string().trim().max(500).default(''),
  format: z.enum(['landscape', 'portrait', 'square']).default('landscape'),
  tone: z.enum(['friendly', 'professional', 'energetic', 'calm']).default('friendly'),
  language: z.string().trim().min(2).max(30).default('English'),
});

export const WalkthroughPatch = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  steps: z.array(Step).min(1).max(MAX_STEPS).optional(),
});

// What the AI returns. Coordinates are clamped so a wrong guess can never leave the picture.
export const AiSteps = z.object({
  title: z.string().transform((s) => s.slice(0, 120)),
  steps: z
    .array(
      z.object({
        screenshot: z.number().int(),
        title: z.string().transform((s) => s.slice(0, 80)),
        narration: z.string().transform((s) => s.slice(0, 500)),
        highlight: z
          .object({
            x: z.number(),
            y: z.number(),
            w: z.number(),
            h: z.number(),
            label: z.string().transform((s) => s.slice(0, 60)),
          })
          .nullable()
          .optional(),
      }),
    )
    .min(1)
    .max(MAX_STEPS),
});

export function clampFocus(f: {x: number; y: number; w: number; h: number; label?: string}): FocusT {
  const w = Math.min(1, Math.max(0.05, f.w));
  const h = Math.min(1, Math.max(0.05, f.h));
  return {
    x: Math.min(1 - w, Math.max(0, f.x)),
    y: Math.min(1 - h, Math.max(0, f.y)),
    w,
    h,
    label: f.label ? f.label.slice(0, 60) : undefined,
  };
}

export type WalkthroughRow = {
  id: string;
  product_id: string;
  title: string;
  format: 'landscape' | 'portrait' | 'square';
  tone: string;
  language: string;
  goal: string;
  steps: StepT[];
  created_at: string;
  updated_at: string;
};
export const WALK_COLUMNS = 'id,product_id,title,format,tone,language,goal,steps,created_at,updated_at';
