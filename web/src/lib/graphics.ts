// 20a graphics.ts
// Shared by the graphics API routes and pages. No secrets and no browser code here.
import {z} from 'zod';
import {readableOn} from '@/lib/scripts';

export const PRESETS = {
  'youtube-thumbnail': {label: 'YouTube thumbnail', width: 1280, height: 720, bgSize: '1536x864'},
  'square-post': {label: 'Square post (Instagram, Facebook, LinkedIn)', width: 1080, height: 1080, bgSize: '1024x1024'},
  'story': {label: 'Story or vertical cover (9:16)', width: 1080, height: 1920, bgSize: '864x1536'},
  'banner': {label: 'Promotional banner', width: 1500, height: 500, bgSize: '1536x864'},
  'carousel': {label: 'Carousel slide', width: 1080, height: 1350, bgSize: '864x1536'},
  'poster': {label: 'Poster', width: 1080, height: 1620, bgSize: '864x1536'},
} as const;
export type PresetId = keyof typeof PRESETS;
export const PRESET_IDS = Object.keys(PRESETS) as [PresetId, ...PresetId[]];

export const PURPOSES = [
  {id: 'promo', label: 'Promote the product'},
  {id: 'announcement', label: 'Announce something new'},
  {id: 'feature', label: 'Highlight one feature'},
  {id: 'video-cover', label: 'Cover for a video'},
  {id: 'launch', label: 'Product launch'},
] as const;

export const TEMPLATES = [
  {id: 'bold', label: 'Text on the left, picture on the right'},
  {id: 'center', label: 'Centred text'},
  {id: 'stack', label: 'Text on top, picture below'},
] as const;
export type TemplateId = (typeof TEMPLATES)[number]['id'];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const frac = z.number().min(-0.5).max(1.5);

const TextLayer = z.object({
  id: z.string().min(1).max(30),
  type: z.literal('text'),
  text: z.string().max(200),
  x: frac, y: frac, w: z.number().min(0.02).max(1.5), h: z.number().min(0.02).max(1.5),
  size: z.number().min(0.01).max(0.3),
  weight: z.union([z.literal(400), z.literal(700), z.literal(800)]),
  color: hex,
  align: z.enum(['left', 'center', 'right']),
  bg: hex.nullable(),
});
const ImageLayer = z.object({
  id: z.string().min(1).max(30),
  type: z.literal('image'),
  path: z.string().max(200),
  x: frac, y: frac, w: z.number().min(0.02).max(1.5), h: z.number().min(0.02).max(1.5),
  fit: z.enum(['contain', 'cover']),
  radius: z.number().min(0).max(0.2),
});
const ShapeLayer = z.object({
  id: z.string().min(1).max(30),
  type: z.literal('shape'),
  x: frac, y: frac, w: z.number().min(0.01).max(1.5), h: z.number().min(0.01).max(1.5),
  color: hex,
  radius: z.number().min(0).max(0.5),
  opacity: z.number().min(0).max(1),
});
export const Layer = z.discriminatedUnion('type', [TextLayer, ImageLayer, ShapeLayer]);
export type LayerT = z.infer<typeof Layer>;
export type TextLayerT = z.infer<typeof TextLayer>;

export const Spec = z.object({
  width: z.number().int().min(200).max(3000),
  height: z.number().int().min(200).max(3000),
  background: z.object({
    color: hex,
    color2: hex.nullable(),
    imagePath: z.string().max(200).nullable(),
    overlay: z.number().min(0).max(0.9),
  }),
  layers: z.array(Layer).max(24),
  meta: z.object({
    template: z.enum(['bold', 'center', 'stack']),
    accent: hex,
    heroPath: z.string().max(200).nullable(),
    logoPath: z.string().max(200).nullable(),
  }),
});
export type SpecT = z.infer<typeof Spec>;

export type Copy = {headline: string; sub: string; cta: string; badge: string};

// Paths a graphic may use: this person's generated pictures and their product images only.
export function pathAllowed(path: string, userId: string): boolean {
  const u = userId.replace(/[^0-9a-f-]/gi, '');
  return (
    new RegExp(`^${u}/images/[0-9a-f-]{36}\\.jpg$`).test(path) ||
    new RegExp(`^${u}/products/[0-9a-f-]{36}/[0-9a-f-]{36}\\.(png|jpg|webp)$`).test(path)
  );
}
export function specPaths(spec: SpecT): string[] {
  const p = new Set<string>();
  if (spec.background.imagePath) p.add(spec.background.imagePath);
  for (const l of spec.layers) if (l.type === 'image') p.add(l.path);
  if (spec.meta.heroPath) p.add(spec.meta.heroPath);
  if (spec.meta.logoPath) p.add(spec.meta.logoPath);
  return [...p];
}

export const defaultTemplate = (preset: PresetId, hasHero: boolean): TemplateId => {
  const p = PRESETS[preset];
  if (p.width > p.height) return preset === 'banner' || !hasHero ? 'center' : 'bold';
  return hasHero ? 'stack' : 'center';
};

// Builds the layers of a graphic from its words, colours and chosen layout.
export function buildLayers(
  template: TemplateId,
  size: {width: number; height: number},
  copy: Copy,
  colours: {bg: string; accent: string; text: string},
  pics: {heroPath: string | null; logoPath: string | null},
): LayerT[] {
  const {width: W, height: H} = size;
  // Font size as a share of the width that fills a box of this height with about `lines` lines.
  const fs = (boxH: number, lines: number, max: number) => Math.min(max, (boxH * H) / lines / 1.2 / W);
  const layers: LayerT[] = [];
  const text = (
    id: string, t: string, x: number, y: number, w: number, h: number, sz: number,
    weight: 400 | 700 | 800, color: string, align: 'left' | 'center' | 'right', bg: string | null = null,
  ) => {
    if (!t.trim()) return;
    layers.push({id, type: 'text', text: t, x, y, w, h, size: sz, weight, color, align, bg});
  };
  const ctaText = readableOn(colours.accent);
  const pill = (x: number, y: number, w: number, h: number) => {
    if (!copy.cta.trim()) return;
    layers.push({id: 'cta-shape', type: 'shape', x, y, w, h, color: colours.accent, radius: 0.5, opacity: 1});
    text('cta', copy.cta, x, y, w, h, fs(h, 1.6, 0.04), 800, ctaText, 'center');
  };
  const hero = (x: number, y: number, w: number, h: number) => {
    if (pics.heroPath) layers.push({id: 'hero', type: 'image', path: pics.heroPath, x, y, w, h, fit: 'contain', radius: 0.012});
  };

  if (template === 'bold') {
    const left = pics.heroPath ? 0.56 : 0.88;
    text('badge', copy.badge, 0.06, 0.07, 0.3, 0.07, fs(0.07, 1.4, 0.03), 800, ctaText, 'left', colours.accent);
    text('headline', copy.headline, 0.06, 0.17, left, 0.4, fs(0.4, 2.2, 0.09), 800, colours.text, 'left');
    text('sub', copy.sub, 0.06, 0.6, left - 0.04, 0.15, fs(0.15, 2, 0.032), 400, colours.text, 'left');
    pill(0.06, 0.8, 0.26, 0.11);
    hero(0.62, 0.1, 0.34, 0.8);
  } else if (template === 'center') {
    text('badge', copy.badge, 0.35, 0.07, 0.3, 0.07, fs(0.07, 1.4, 0.03), 800, ctaText, 'center', colours.accent);
    text('headline', copy.headline, 0.08, 0.17, 0.84, 0.36, fs(0.36, 2.2, 0.085), 800, colours.text, 'center');
    text('sub', copy.sub, 0.14, 0.56, 0.72, 0.16, fs(0.16, 2, 0.032), 400, colours.text, 'center');
    pill(0.32, 0.76, 0.36, 0.11);
  } else {
    text('badge', copy.badge, 0.08, 0.04, 0.3, 0.035, fs(0.035, 1.4, 0.03), 800, ctaText, 'left', colours.accent);
    text('headline', copy.headline, 0.08, 0.09, 0.84, 0.2, fs(0.2, 2.2, 0.085), 800, colours.text, 'left');
    text('sub', copy.sub, 0.08, 0.3, 0.84, 0.09, fs(0.09, 2, 0.04), 400, colours.text, 'left');
    hero(0.08, 0.42, 0.84, 0.4);
    pill(0.2, 0.86, 0.6, 0.075);
  }
  if (pics.logoPath) {
    const s = 0.1;
    layers.push({id: 'logo', type: 'image', path: pics.logoPath, x: 1 - 0.04 - s, y: (0.04 * W) / H, w: s, h: (s * W) / H, fit: 'contain', radius: 0});
  }
  return layers;
}

export function copyFromLayers(layers: LayerT[], fallback: Copy): Copy {
  const t = (id: string, d: string) => {
    const l = layers.find((x) => x.id === id);
    return l && l.type === 'text' ? l.text : d;
  };
  return {headline: t('headline', fallback.headline), sub: t('sub', fallback.sub), cta: t('cta', fallback.cta), badge: t('badge', fallback.badge)};
}

export const GraphicPatch = z.object({title: z.string().trim().min(1).max(120).optional(), spec: Spec.optional()});

export const CreateInput = z.object({
  productId: z.string().uuid(),
  preset: z.enum(PRESET_IDS),
  purpose: z.enum(['promo', 'announcement', 'feature', 'video-cover', 'launch']).default('promo'),
  brief: z.string().trim().max(500).default(''),
  withBackground: z.boolean().default(false),
  useScreenshot: z.boolean().default(true),
});

export const AiCopy = z.object({
  headline: z.string().transform((s) => s.slice(0, 80)),
  sub: z.string().transform((s) => s.slice(0, 140)),
  cta: z.string().transform((s) => s.slice(0, 30)),
  badge: z.string().transform((s) => s.slice(0, 24)),
  backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  backgroundPrompt: z.string().transform((s) => s.slice(0, 400)),
});

export type GraphicRow = {
  id: string;
  product_id: string;
  title: string;
  preset: PresetId;
  purpose: string;
  spec: SpecT;
  bg_prompt: string | null;
  created_at: string;
  updated_at: string;
};
export const GRAPHIC_COLUMNS = 'id,product_id,title,preset,purpose,spec,bg_prompt,created_at,updated_at';
