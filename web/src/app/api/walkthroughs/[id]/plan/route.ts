// 19a walkthroughs plan route.ts
// Turns a walkthrough into a video plan for the Content Studio. Free: no AI is used.
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {FORMATS} from '@/lib/format';
import {signPlan} from '@/lib/media';
import {uuidLike} from '@/lib/products';
import {readableOn} from '@/lib/scripts';
import {WALK_COLUMNS, type WalkthroughRow} from '@/lib/walkthroughs';

const DARK = ['#14213d', '#1b2a41', '#102a43', '#2d1b4e', '#0f3d3e'];

export async function GET(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  if (!uuidLike.test(id)) return NextResponse.json({error: 'Walkthrough not found.'}, {status: 404});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data} = await supabase.from('walkthroughs').select(WALK_COLUMNS).eq('id', id).maybeSingle();
  const w = data as WalkthroughRow | null;
  if (!w) return NextResponse.json({error: 'Walkthrough not found.'}, {status: 404});
  if (w.steps.some((s) => !s.path.startsWith(`${user.id}/`))) {
    return NextResponse.json({error: 'One of the screenshots is not available.'}, {status: 400});
  }

  const f = FORMATS[w.format];
  const plan = {
    title: w.title,
    fps: 30,
    width: f.width,
    height: f.height,
    starter: 'business' as const,
    scenes: w.steps.map((s, i) => {
      const background = DARK[i % DARK.length];
      return {
        id: `s${i + 1}`,
        title: s.title,
        narration: s.narration,
        durationSec: s.durationSec,
        visualIdea: `Screenshot: ${s.title}`,
        background,
        textColor: readableOn(background),
        step: i + 1,
        layers: [
          {
            id: `shot-${i + 1}`,
            type: 'image' as const,
            fit: 'contain' as const,
            path: s.path,
            aspect: s.aspect,
            ...(s.focus ? {focus: s.focus} : {}),
            ...(s.video ? {video: s.video} : {}),
          },
        ],
      };
    }),
  };
  const signed = await signPlan(createAdminClient(), plan);
  return NextResponse.json({plan: signed});
}
