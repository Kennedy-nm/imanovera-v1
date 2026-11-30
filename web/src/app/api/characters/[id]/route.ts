// 7a characters id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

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