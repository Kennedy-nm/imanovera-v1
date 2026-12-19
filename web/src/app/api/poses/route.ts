// 9a poses route.ts
import OpenAI, {toFile} from 'openai';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {createClient} from '@/lib/supabase/server';
import {signPaths} from '@/lib/media';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits, creditBalance} from '@/lib/credits';

const openai = new OpenAI();

const Input = z.object({
  requests: z
    .array(
      z.object({
        key: z.string().max(60),
        characterId: z.string().uuid(),
        description: z.string().trim().min(3).max(200),
      }),
    )
    .min(1)
    .max(6),
});

type Done = {key: string; poseId: string; path: string};
type Failed = {key: string; reason: 'blocked' | 'error'};

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: 'Invalid pose request.'}, {status: 400});
  }
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {requests} = parsed.data;

  const needed = requests.length * COST.pose;
  const balance = await creditBalance(user.id);
  if (balance < needed) return notEnoughCredits(balance, needed);
  const ids = [...new Set(requests.map((r) => r.characterId))];

  try {
    const {data: chars} = await supabase.from('characters').select('id,image_path').in('id', ids);
    const byId = new Map((chars ?? []).map((c) => [c.id as string, c.image_path as string]));

    const baseBytes = new Map<string, Buffer>();
    for (const id of ids) {
      const imagePath = byId.get(id);
      if (!imagePath) return NextResponse.json({error: 'Character not found.'}, {status: 404});
      const {data: blob, error} = await supabase.storage.from('assets').download(imagePath);
      if (error || !blob) {
        return NextResponse.json({error: 'A character picture could not be found.'}, {status: 400});
      }
      baseBytes.set(id, Buffer.from(await blob.arrayBuffer()));
    }

    const results: (Done | Failed)[] = await Promise.all(
      requests.map(async (r): Promise<Done | Failed> => {
        let spendId: string | null = null;
        try {
          const charge = await spendCredits(user.id, COST.pose, 'pose');
          if (!charge.ok) return {key: r.key, reason: 'error'};
          spendId = charge.id;

          const out = await openai.images.edit({
            model: 'gpt-image-2.5-flare',
            image: await toFile(baseBytes.get(r.characterId)!, 'character.png', {type: 'image/png'}),
            prompt:
              `Show this exact same character: ${r.description}. ` +
              'Keep the same face, hair, glasses, clothes, colours, proportions and drawing style. ' +
              'Full body, no background, no ground, no shadow, no text or letters.',
            size: '1024x1024',
            quality: 'medium',
            background: 'transparent',
            output_format: 'png',
          });
          const b64 = out.data?.[0]?.b64_json;
          if (!b64) throw new Error('No image returned');

          const path = `${user.id}/poses/${randomUUID()}.png`;
          const {error: uploadError} = await supabase.storage
            .from('assets')
            .upload(path, Buffer.from(b64, 'base64'), {contentType: 'image/png'});
          if (uploadError) throw uploadError;

          const {data: row, error: rowError} = await supabase
            .from('character_poses')
            .insert({
              character_id: r.characterId,
              name: r.description.slice(0, 80),
              description: r.description,
              image_path: path,
            })
            .select('id')
            .single();
          if (rowError || !row) throw rowError ?? new Error('Could not save the pose');

          return {key: r.key, poseId: row.id as string, path};
        } catch (e) {
          await refundCredits(spendId);
          const code = typeof e === 'object' && e !== null && 'code' in e ? String(e.code) : '';
          console.error(`Pose failed (${code || 'unknown'}): ${r.description}`);
          return {key: r.key, reason: code === 'moderation_blocked' ? 'blocked' : 'error'};
        }
      }),
    );

    const done = results.filter((r): r is Done => 'path' in r);
    const failed = results.filter((r): r is Failed => 'reason' in r);
    const urls = await signPaths(supabase, done.map((d) => d.path));
    return NextResponse.json({
      poses: done.map((d) => ({...d, url: urls.get(d.path)})),
      failed,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({error: 'Could not draw the characters right now. Please try again.'}, {status: 500});
  }
}