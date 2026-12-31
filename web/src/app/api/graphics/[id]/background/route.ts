// 20a graphics background route.ts
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {signPaths} from '@/lib/media';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {uuidLike} from '@/lib/products';
import {makeBackground} from '@/lib/graphicBg';
import {GRAPHIC_COLUMNS, type GraphicRow} from '@/lib/graphics';

export const maxDuration = 90;

const Input = z.object({prompt: z.string().trim().min(3).max(400).optional()});

export async function POST(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const parsed = Input.safeParse(await req.json().catch(() => ({})));
  if (!uuidLike.test(id) || !parsed.success) return NextResponse.json({error: 'Please check the request.'}, {status: 400});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data} = await supabase.from('graphics').select(GRAPHIC_COLUMNS).eq('id', id).maybeSingle();
  const row = data as GraphicRow | null;
  if (!row) return NextResponse.json({error: 'Graphic not found.'}, {status: 404});

  const prompt = parsed.data.prompt ?? row.bg_prompt ?? 'calm abstract shapes in the brand colours';
  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(user.id, COST.graphicBackground, 'graphic background', id);
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.graphicBackground);
    chargeId = charge.id;

    const path = await makeBackground(user.id, row.preset, prompt);
    const spec = {...row.spec, background: {...row.spec.background, imagePath: path, overlay: Math.max(row.spec.background.overlay, 0.4)}};
    const {error} = await supabase
      .from('graphics')
      .update({spec, bg_prompt: prompt, updated_at: new Date().toISOString()})
      .eq('id', id);
    if (error) throw new Error(error.message);
    const urls = await signPaths(createAdminClient(), [path], 3600);
    return NextResponse.json({spec, urls: Object.fromEntries(urls)});
  } catch (e) {
    console.error('graphic background failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'The background picture did not work. Your credits were returned. Please try again.'}, {status: 502});
  }
}
