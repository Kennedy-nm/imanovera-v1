// 20a graphicBg.ts
// Server-only. Draws a background picture for a graphic and saves it privately.
import OpenAI from 'openai';
import {randomUUID} from 'node:crypto';
import {createAdminClient} from '@/lib/supabase/admin';
import {PRESETS, type PresetId} from '@/lib/graphics';

const openai = new OpenAI();

const STYLE =
  'A clean, modern marketing background illustration with soft shapes, gentle gradients and plenty of calm empty space for text. ' +
  'No text, letters, numbers, logos, screens showing interfaces, real people or brands anywhere in the picture. Suitable for all ages. Scene: ';

export async function makeBackground(userId: string, preset: PresetId, prompt: string): Promise<string> {
  const result = await openai.images.generate({
    model: 'gpt-image-2.5-flare',
    prompt: STYLE + prompt,
    size: PRESETS[preset].bgSize as '1536x864',
    quality: 'low',
    output_format: 'jpeg',
    output_compression: 80,
  });
  const b64 = result.data?.[0]?.b64_json;
  if (!b64) throw new Error('No image returned');
  const path = `${userId}/images/${randomUUID()}.jpg`;
  const {error} = await createAdminClient().storage.from('assets').upload(path, Buffer.from(b64, 'base64'), {contentType: 'image/jpeg'});
  if (error) throw error;
  return path;
}
