// 22a campaigns.ts
import {z} from 'zod';

export const KINDS = {video: 'Video', graphic: 'Graphic', social: 'Social post', note: 'Note'} as const;
export type KindId = keyof typeof KINDS;
const KIND_IDS = ['video', 'graphic', 'social', 'note'] as const;

const clip = (n: number) => z.string().trim().max(n);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)));

export const CreateInput = z.object({
  productId: z.string().uuid(),
  name: clip(120).min(2),
  goal: clip(500).optional(),
  startDate: day,
  weeks: z.number().int().min(1).max(8),
  withPlan: z.boolean(),
});

export const CampaignPatch = z.object({
  name: clip(120).min(2).optional(),
  goal: clip(500).optional(),
  status: z.enum(['draft', 'active', 'completed']).optional(),
});

export const ItemInput = z.object({
  kind: z.enum(KIND_IDS),
  title: clip(150).min(1),
  notes: clip(1000).optional(),
  platform: clip(40).optional(),
  plannedDate: day,
});
export const ItemPatch = z.object({
  kind: z.enum(KIND_IDS).optional(),
  title: clip(150).min(1).optional(),
  notes: clip(1000).optional(),
  platform: clip(40).optional(),
  plannedDate: day.optional(),
  done: z.boolean().optional(),
});

export const AiPlan = z.object({
  items: z
    .array(
      z.object({
        kind: z.enum(KIND_IDS),
        title: clip(150),
        notes: clip(500),
        platform: clip(40),
        dayOffset: z.number().int().min(0).max(70),
      }),
    )
    .min(1)
    .max(40),
});

export type CampaignRow = {
  id: string;
  product_id: string;
  name: string;
  goal: string;
  start_date: string;
  end_date: string;
  status: 'draft' | 'active' | 'completed';
  updated_at: string;
};
export const CAMPAIGN_COLUMNS = 'id,product_id,name,goal,start_date,end_date,status,updated_at';

export type ItemRow = {
  id: string;
  campaign_id: string;
  kind: KindId;
  title: string;
  notes: string;
  platform: string;
  planned_date: string;
  done: boolean;
};
export const ITEM_COLUMNS = 'id,campaign_id,kind,title,notes,platform,planned_date,done';

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
