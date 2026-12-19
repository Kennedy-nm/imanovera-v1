// 10a export route.ts
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {processQueue} from '@/lib/renderQueue';
import {collectPaths} from '@/lib/media';
import {MUSIC_IDS} from '@/lib/music';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';

const mediaPath = z.string().regex(/^[0-9a-f-]{36}\/(audio|images|photos)\/[0-9a-f-]{36}\.(mp3|jpg)$/);
const characterPath = z.string().regex(/^[0-9a-f-]{36}\/(characters|poses)\/[0-9a-f-]{36}\.png$/);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const imageLayer = z.object({
  id: z.string().max(40),
  type: z.literal('image'),
  fit: z.enum(['contain', 'cover']),
  path: mediaPath,
});

const characterLayer = z.object({
  id: z.string().max(40),
  type: z.literal('character'),
  characterId: z.string().uuid(),
  characterName: z.string().max(60).optional(),
  pose: z.string().max(200).optional(),
  poseId: z.string().uuid().nullable().optional(),
  path: characterPath,
  x: z.number().min(0).max(1),
  scale: z.number().min(0.2).max(1.2),
});

const layer = z.discriminatedUnion('type', [imageLayer, characterLayer]);

const dialogueLine = z.object({
  id: z.string().max(40),
  characterId: z.string().uuid().nullable(),
  speakerName: z.string().max(60),
  text: z.string().max(300),
  voice: z.string().max(20),
  audioPath: mediaPath.optional(),
  audioSec: z.number().min(0).max(120).optional(),
});

const Input = z.object({
  plan: z.object({
    title: z.string().max(200),
    fps: z.literal(30),
    width: z.literal(1280),
    height: z.literal(720),
    starter: z.enum(['explainer', 'business', 'teacher', 'story']).optional(),
    seriesId: z.string().uuid().optional(),
    music: z.object({trackId: z.enum(MUSIC_IDS), volume: z.number().min(0).max(1)}).optional(),
    captions: z.boolean().optional(),
    scenes: z
      .array(
        z.object({
          id: z.string().max(40),
          title: z.string().max(200),
          narration: z.string().max(600),
          durationSec: z.number().min(1).max(120),
          visualIdea: z.string().max(400),
          background: hex,
          textColor: hex,
          audioPath: mediaPath.optional(),
          imagePath: mediaPath.optional(),
          layers: z.array(layer).max(6).optional(),
          dialogue: z.array(dialogueLine).max(8).optional(),
        }),
      )
      .min(1)
      .max(12),
  }),
});

export async function POST(req: Request) {
  // The hosted site cannot render video yet (cloud rendering comes later). Stop before anything is charged.
  if (process.env.VERCEL) {
    return NextResponse.json(
      {error: 'MP4 export is coming soon to the online version. You can still preview your video here.'},
      {status: 503},
    );
  }
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      {error: 'The video is not ready to export. Make sure every character and picture has been drawn.'},
      {status: 400},
    );
  }

  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  // Users may only export their own files.
  const paths = collectPaths(parsed.data.plan as Record<string, unknown>);
  if (paths.some((p) => !p.startsWith(`${user.id}/`))) {
    return NextResponse.json({error: 'Some media in this video is not available.'}, {status: 400});
  }

  // One export at a time per user.
  const {data: active} = await supabase
    .from('render_jobs')
    .select('id')
    .in('status', ['queued', 'rendering'])
    .limit(1);
  if (active && active.length > 0) {
    return NextResponse.json({error: 'You already have an export in progress.'}, {status: 429});
  }

  const charge = await spendCredits(user.id, COST.export, 'export');
  if (!charge.ok) return notEnoughCredits(charge.balance, COST.export);

  const {data: job, error} = await supabase
    .from('render_jobs')
    .insert({plan: parsed.data.plan, status: 'queued', progress: 0, spend_id: charge.id})
    .select('id')
    .single();
  if (error || !job) {
    await refundCredits(charge.id);
    console.error(error);
    return NextResponse.json({error: 'Could not start the export. Please try again.'}, {status: 500});
  }

  void processQueue();
  return NextResponse.json({jobId: job.id});
}

export async function GET() {
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  void processQueue();

  const {data} = await supabase
    .from('render_jobs')
    .select('id,status,progress')
    .in('status', ['queued', 'rendering'])
    .order('created_at', {ascending: false})
    .limit(1);
  return NextResponse.json({job: data?.[0] ?? null});
}
