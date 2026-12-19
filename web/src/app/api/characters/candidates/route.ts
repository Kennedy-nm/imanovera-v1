// 9a candidates route.ts
import OpenAI from 'openai';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {createClient} from '@/lib/supabase/server';
import {signPaths} from '@/lib/media';
import {CHARACTER_PROMPT_PREFIX} from '@/lib/style';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';

const openai = new OpenAI();

const pngPath = z.string().regex(/^[0-9a-f-]{36}\/characters\/[0-9a-f-]{36}\.png$/);
const Input = z.object({
  description: z.string().trim().min(10).max(500),
  discard: z.array(pngPath).max(5).optional(),
});

const VARIATIONS = [
  '',
  ' Make it a distinct alternative design, with a different face shape and expression, keeping everything in the description.',
  ' Make it another distinct alternative design, with different proportions and hairstyle, keeping everything in the description.',
];

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: 'Please describe your character in a sentence or two.'}, {status: 400});
  }
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const charge = await spendCredits(user.id, COST.characterOptions, 'character options');
  if (!charge.ok) return notEnoughCredits(charge.balance, COST.characterOptions);

  const results = await Promise.all(
    VARIATIONS.map(async (variation) => {
      try {
        const r = await openai.images.generate({
          model: 'gpt-image-2.5-flare',
          prompt: CHARACTER_PROMPT_PREFIX + parsed.data.description + variation,
          size: '1024x1024',
          quality: 'medium',
          background: 'transparent',
          output_format: 'png',
        });
        const b64 = r.data?.[0]?.b64_json;
        if (!b64) return null;
        const path = `${user.id}/characters/${randomUUID()}.png`;
        const {error} = await supabase.storage
          .from('assets')
          .upload(path, Buffer.from(b64, 'base64'), {contentType: 'image/png'});
        if (error) throw error;
        return {path};
      } catch (e) {
        const code = typeof e === 'object' && e !== null && 'code' in e ? String(e.code) : 'unknown';
        console.error(`Character option failed (${code})`);
        return null;
      }
    }),
  );
  const ok = results.filter((r): r is {path: string} => r !== null);
  if (ok.length === 0) {
    await refundCredits(charge.id);
    return NextResponse.json(
      {error: 'I could not draw that character. Try describing it a little differently.'},
      {status: 422},
    );
  }

  // The previous batch of options is no longer needed.
  const discard = (parsed.data.discard ?? []).filter((p) => p.startsWith(`${user.id}/`));
  if (discard.length > 0) await supabase.storage.from('assets').remove(discard);

  const urls = await signPaths(supabase, ok.map((o) => o.path));
  return NextResponse.json({candidates: ok.map((o) => ({path: o.path, url: urls.get(o.path)}))});
}