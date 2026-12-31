// 21a social.ts
import {z} from 'zod';

// Limits are the platforms' usual public limits. They can change, so the page tells the owner to check before posting.
export const SOCIAL = {
  youtube: {label: 'YouTube', title: 100, description: 5000, tags: 15},
  tiktok: {label: 'TikTok', title: 90, description: 2200, tags: 5},
  instagram: {label: 'Instagram', title: 80, description: 2200, tags: 15},
  facebook: {label: 'Facebook', title: 100, description: 5000, tags: 5},
  linkedin: {label: 'LinkedIn', title: 100, description: 3000, tags: 5},
  x: {label: 'X', title: 60, description: 270, tags: 3},
} as const;
export type SocialId = keyof typeof SOCIAL;
export const SOCIAL_IDS = Object.keys(SOCIAL) as [SocialId, ...SocialId[]];

const clip = (n: number) => z.string().trim().max(n);

export const CreateInput = z.object({
  productId: z.string().uuid(),
  scriptId: z.string().uuid().nullable().optional(),
  graphicId: z.string().uuid().nullable().optional(),
  platforms: z.array(z.enum(SOCIAL_IDS)).min(1).max(6),
  brief: clip(500).optional(),
});

export const AiPosts = z.object({
  posts: z
    .array(
      z.object({
        platform: z.enum(SOCIAL_IDS),
        title: clip(150),
        description: clip(5000),
        hashtags: z.array(clip(40)).max(20),
      }),
    )
    .min(1)
    .max(6),
});

export const cleanTag = (t: string) => t.replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 40);

export const SocialPatch = z.object({
  title: clip(200).optional(),
  description: clip(5000).optional(),
  hashtags: z.array(clip(40)).max(30).optional(),
  graphicId: z.string().uuid().nullable().optional(),
  status: z.enum(['draft', 'ready', 'published']).optional(),
  publishedUrl: z.union([z.literal(''), z.string().trim().url().max(500).refine((u) => /^https?:\/\//i.test(u))]).optional(),
});

export type SocialRow = {
  id: string;
  product_id: string;
  script_id: string | null;
  graphic_id: string | null;
  platform: SocialId;
  title: string;
  description: string;
  hashtags: string[];
  status: 'draft' | 'ready' | 'published';
  published_url: string | null;
  published_at: string | null;
  updated_at: string;
};
export const SOCIAL_COLUMNS = 'id,product_id,script_id,graphic_id,platform,title,description,hashtags,status,published_url,published_at,updated_at';

export const postText = (p: {platform: SocialId; title: string; description: string; hashtags: string[]}) =>
  `${SOCIAL[p.platform].label}\n\nTitle:\n${p.title}\n\nDescription:\n${p.description}\n\nHashtags:\n${p.hashtags.map((h) => `#${h}`).join(' ')}\n`;
