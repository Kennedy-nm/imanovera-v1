// 8b characters route.ts
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {signPaths} from '@/lib/media';
import {MAX_CHARACTERS, NARRATOR_VOICES} from '@/lib/style';

const pngPath = z.string().regex(/^[0-9a-f-]{36}\/characters\/[0-9a-f-]{36}\.png$/);
const Input = z.object({
  seriesId: z.string().uuid(),
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().min(5).max(500),
  imagePath: pngPath,
  voice: z.enum(NARRATOR_VOICES).default('alloy'),
  discard: z.array(pngPath).max(5).optional(),
});

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: 'Please give the character a name.'}, {status: 400});
  }
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {seriesId, name, description, imagePath, voice} = parsed.data;
  if (!imagePath.startsWith(`${user.id}/`)) {
    return NextResponse.json({error: 'That picture is not available.'}, {status: 400});
  }

  const {data: series} = await supabase.from('series').select('id').eq('id', seriesId).maybeSingle();
  if (!series) return NextResponse.json({error: 'Series not found.'}, {status: 404});

  const {count} = await supabase
    .from('characters')
    .select('id', {count: 'exact', head: true})
    .eq('series_id', seriesId);
  if ((count ?? 0) >= MAX_CHARACTERS) {
    return NextResponse.json({error: `A series can have up to ${MAX_CHARACTERS} characters.`}, {status: 400});
  }

  const {data: row, error} = await supabase
    .from('characters')
    .insert({series_id: seriesId, name, description, image_path: imagePath, voice})
    .select('id,name,description,image_path,voice')
    .single();
  if (error || !row) {
    console.error(error);
    return NextResponse.json({error: 'Could not save the character. Please try again.'}, {status: 500});
  }

  // The options that were not chosen are no longer needed.
  const discard = (parsed.data.discard ?? []).filter((p) => p !== imagePath && p.startsWith(`${user.id}/`));
  if (discard.length > 0) await supabase.storage.from('assets').remove(discard);

  const urls = await signPaths(supabase, [row.image_path]);
  return NextResponse.json({
    character: {
      id: row.id,
      name: row.name,
      description: row.description,
      voice: row.voice,
      imageUrl: urls.get(row.image_path),
    },
  });
}