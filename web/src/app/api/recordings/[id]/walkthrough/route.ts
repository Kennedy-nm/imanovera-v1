// 19a recordings walkthrough route.ts
// Saves the reviewed steps of a screen recording as a walkthrough. Free: no AI is used.
import {NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {uuidLike} from '@/lib/products';
import {clampFocus, type StepT} from '@/lib/walkthroughs';
import {BuildInput} from '@/lib/recordings';

export async function POST(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const parsed = BuildInput.safeParse(await req.json().catch(() => null));
  if (!uuidLike.test(id) || !parsed.success) return NextResponse.json({error: 'Please check the steps.'}, {status: 400});
  const input = parsed.data;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: rec} = await supabase.from('recordings').select('id,product_id,path').eq('id', id).maybeSingle();
  if (!rec || !(rec.path as string).startsWith(`${user.id}/`)) return NextResponse.json({error: 'Recording not found.'}, {status: 404});

  // Make sure the upload really finished.
  const {data: check} = await createAdminClient().storage.from('recordings').createSignedUrl(rec.path as string, 60);
  if (!check?.signedUrl) {
    return NextResponse.json({error: 'The video did not finish uploading. Please upload it again.'}, {status: 400});
  }

  const steps: StepT[] = input.steps.map((s, i) => {
    const start = Math.min(input.durationSec - 1, Math.max(0, s.startSec));
    const end = Math.min(input.durationSec, Math.max(start + 2, s.endSec));
    return {
      id: `r${i + 1}-${randomUUID().slice(0, 6)}`,
      path: rec.path as string,
      aspect: input.aspect,
      title: s.title,
      narration: s.narration,
      durationSec: Math.min(60, Math.max(2, Math.round((end - start) * 10) / 10)),
      focus: s.focus ? clampFocus(s.focus) : null,
      video: {startSec: Math.round(start * 10) / 10, endSec: Math.round(end * 10) / 10},
    };
  });

  const {data, error} = await supabase
    .from('walkthroughs')
    .insert({
      owner_id: user.id,
      product_id: rec.product_id,
      title: input.title,
      format: input.format,
      tone: input.tone,
      language: input.language,
      goal: '',
      steps,
    })
    .select('id')
    .single();
  if (error || !data) return NextResponse.json({error: 'Could not save the walkthrough.'}, {status: 500});
  return NextResponse.json({id: data.id});
}
