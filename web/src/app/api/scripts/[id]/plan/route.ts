// 17a scripts plan route.ts
// Turns an approved storyboard into a video plan for the Content Studio. Free: no AI is used.
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {FORMATS} from '@/lib/format';
import {uuidLike} from '@/lib/products';
import {SCRIPT_COLUMNS, motionFrom, readableOn, type ScriptRow} from '@/lib/scripts';

const PALETTE = ['#1e6fd9', '#3b4a63', '#2e8b57', '#c2571a', '#6a3fa0', '#0f3d3e'];

export async function GET(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  if (!uuidLike.test(id)) return NextResponse.json({error: 'Script not found.'}, {status: 404});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: found} = await supabase.from('scripts').select(SCRIPT_COLUMNS).eq('id', id).maybeSingle();
  const script = found as ScriptRow | null;
  if (!script) return NextResponse.json({error: 'Script not found.'}, {status: 404});
  if (script.storyboard_status !== 'approved' || !script.storyboard) {
    return NextResponse.json({error: 'Please approve the storyboard first.'}, {status: 400});
  }
  const {data: product} = await supabase.from('products').select('brand_colours').eq('id', script.product_id).maybeSingle();
  const brand = ((product?.brand_colours as string[] | undefined) ?? []).filter((c) => /^#[0-9a-fA-F]{6}$/.test(c));
  const colours = brand.length > 0 ? brand : PALETTE;

  const f = FORMATS[script.format];
  const plan = {
    title: script.title,
    fps: 30,
    width: f.width,
    height: f.height,
    starter: 'explainer' as const,
    scenes: script.storyboard.map((s, i) => {
      const background = colours[i % colours.length];
      return {
        id: `s${i + 1}`,
        title: s.overlay || `Scene ${i + 1}`,
        narration: s.narration,
        durationSec: Math.min(15, Math.max(4, s.durationSec)),
        visualIdea: s.visual,
        ...(motionFrom(s.animation) ? {motion: motionFrom(s.animation)} : {}),
        background,
        textColor: readableOn(background),
      };
    }),
  };
  return NextResponse.json({plan});
}
