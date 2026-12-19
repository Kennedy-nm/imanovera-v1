// 8d characters id route.ts
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {NARRATOR_VOICES, VOICE_AGES} from '@/lib/style';

const PatchInput = z
  .object({voice: z.enum(NARRATOR_VOICES).optional(), voiceAge: z.enum(VOICE_AGES).optional()})
  .refine((d) => d.voice || d.voiceAge);

// Changes the voice of a character.
export async function PATCH(req: Request, {params}: {params: Promise<{id: string}>}) {
  const parsed = PatchInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please choose a voice.'}, {status: 400});

  const {id} = await params;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const patch: {voice?: string; voice_age?: string} = {};
  if (parsed.data.voice) patch.voice = parsed.data.voice;
  if (parsed.data.voiceAge) patch.voice_age = parsed.data.voiceAge;

  const {data, error} = await supabase
    .from('characters')
    .update(patch)
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (error) {
    console.error(error);
    return NextResponse.json({error: 'Could not change the voice.'}, {status: 500});
  }
  if (!data) return NextResponse.json({error: 'Character not found.'}, {status: 404});
  return NextResponse.json({ok: true});
}

export async function DELETE(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: character} = await supabase.from('characters').select('id,image_path').eq('id', id).maybeSingle();
  if (!character) return NextResponse.json({error: 'Character not found.'}, {status: 404});

  const {data: poses} = await supabase.from('character_poses').select('image_path').eq('character_id', id);
  const files = [character.image_path as string, ...(poses ?? []).map((p) => p.image_path as string)];
  await supabase.storage.from('assets').remove(files);

  const {error} = await supabase.from('characters').delete().eq('id', id);
  if (error) {
    console.error(error);
    return NextResponse.json({error: 'Could not remove the character.'}, {status: 500});
  }
  return NextResponse.json({ok: true});
}
