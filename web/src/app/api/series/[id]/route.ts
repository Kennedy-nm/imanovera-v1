// 7a series id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

export async function DELETE(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: series} = await supabase.from('series').select('id').eq('id', id).maybeSingle();
  if (!series) return NextResponse.json({error: 'Series not found.'}, {status: 404});

  const {data: characters} = await supabase.from('characters').select('id,image_path').eq('series_id', id);
  const characterIds = (characters ?? []).map((c) => c.id as string);
  const files = (characters ?? []).map((c) => c.image_path as string);
  if (characterIds.length > 0) {
    const {data: poses} = await supabase.from('character_poses').select('image_path').in('character_id', characterIds);
    files.push(...(poses ?? []).map((p) => p.image_path as string));
  }
  if (files.length > 0) await supabase.storage.from('assets').remove(files);

  const {error} = await supabase.from('series').delete().eq('id', id);
  if (error) {
    console.error(error);
    return NextResponse.json({error: 'Could not delete the series.'}, {status: 500});
  }
  return NextResponse.json({ok: true});
}