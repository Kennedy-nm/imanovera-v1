// 14a products.ts
// Shared by the product pages and the product API routes. No secrets here.
import {z} from 'zod';

export const CATEGORIES = [
  {id: 'saas', label: 'Software (SaaS)'},
  {id: 'app', label: 'Mobile app'},
  {id: 'ebook', label: 'eBook'},
  {id: 'course', label: 'Online course'},
  {id: 'template', label: 'Template'},
  {id: 'plugin', label: 'Plugin or extension'},
  {id: 'other', label: 'Something else'},
] as const;

const list = (max: number, len: number) =>
  z.array(z.string().trim().min(1).max(len)).max(max);

export const ProductFields = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.enum(['saas', 'app', 'ebook', 'course', 'template', 'plugin', 'other']),
  description: z.string().trim().max(4000),
  websiteUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'Use a full web address starting with https://'),
  targetAudience: z.string().trim().max(1000),
  mainProblem: z.string().trim().max(1000),
  benefits: list(20, 300),
  features: list(30, 300),
  pricing: z.string().trim().max(300),
  callToAction: z.string().trim().max(200),
  brandColours: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(6),
});
export type ProductFieldsT = z.infer<typeof ProductFields>;

export const ProductCreate = ProductFields.partial().extend({
  name: ProductFields.shape.name,
});
export const ProductUpdate = ProductFields.partial();

// What the AI analysis returns. Everything the AI worked out itself goes in `assumptions`.
export const Analysis = z.object({
  purpose: z.string().transform((s) => s.slice(0, 600)),
  customers: z.string().transform((s) => s.slice(0, 600)),
  problems: z.array(z.string().transform((s) => s.slice(0, 300))).max(8),
  benefits: z.array(z.string().transform((s) => s.slice(0, 300))).max(10),
  features: z.array(z.string().transform((s) => s.slice(0, 300))).max(15),
  differentiation: z.string().transform((s) => s.slice(0, 600)),
  messages: z.array(z.string().transform((s) => s.slice(0, 250))).max(8),
  contentIdeas: z
    .array(
      z.object({
        title: z.string().transform((s) => s.slice(0, 120)),
        purpose: z.string().transform((s) => s.slice(0, 250)),
      }),
    )
    .max(10),
  assumptions: z.array(z.string().transform((s) => s.slice(0, 300))).max(10),
  questions: z.array(z.string().transform((s) => s.slice(0, 250))).max(8),
});
export type AnalysisT = z.infer<typeof Analysis>;

export type ProductRow = {
  id: string;
  name: string;
  category: string;
  description: string;
  website_url: string | null;
  target_audience: string;
  main_problem: string;
  benefits: string[];
  features: string[];
  pricing: string;
  call_to_action: string;
  brand_colours: string[];
  analysis: AnalysisT | null;
  analysis_at: string | null;
  created_at: string;
  updated_at: string;
};

export const PRODUCT_COLUMNS =
  'id,name,category,description,website_url,target_audience,main_problem,benefits,features,pricing,call_to_action,brand_colours,analysis,analysis_at,created_at,updated_at';

// Turns the form fields into database columns.
export function toColumns(f: Partial<ProductFieldsT>) {
  const c: Record<string, unknown> = {};
  if (f.name !== undefined) c.name = f.name;
  if (f.category !== undefined) c.category = f.category;
  if (f.description !== undefined) c.description = f.description;
  if (f.websiteUrl !== undefined) c.website_url = f.websiteUrl === '' ? null : f.websiteUrl;
  if (f.targetAudience !== undefined) c.target_audience = f.targetAudience;
  if (f.mainProblem !== undefined) c.main_problem = f.mainProblem;
  if (f.benefits !== undefined) c.benefits = f.benefits;
  if (f.features !== undefined) c.features = f.features;
  if (f.pricing !== undefined) c.pricing = f.pricing;
  if (f.callToAction !== undefined) c.call_to_action = f.callToAction;
  if (f.brandColours !== undefined) c.brand_colours = f.brandColours;
  return c;
}

export const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
