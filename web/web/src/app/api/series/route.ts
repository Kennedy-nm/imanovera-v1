// 8b series route.ts
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {signPaths} from '@/lib/media';
import {FLAT_CARTOON_STYLE, MAX_SERIES, NARRATOR_VOICES} from '@/lib/style';

const Input = z.object({
  name: z.string().trim().min(1).max(120),
  narratorVoice: z.enum(NARRATOR_VOICES).default('alloy'),
});

type CharacterRow = {id: string; series_id: string; name: string; description: string; image_path: string; voice: string};

export async function GET() {
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: series} = await supabase
    .from('series')
    .select('id,name,narrator_voice,created_at')
    .order('created_at', {ascending: false})
    .limit(50);

  const ids = (series ?? []).map((s) => s.id as string);
  let characters: CharacterRow[] = [];
  if (ids.length > 0) {
    const {data} = await supabase
      .from('characters')
      .select('id,series_id,name,description,image_path,voice')
      .in('series_id', ids)
      .order('created_at', {ascending: true});
    characters = (data ?? []) as CharacterRow[];
  }
  const urls = await signPaths(supabase, characters.map((c) => c.image_path));

  return NextResponse.json({
    series: (series ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      narratorVoice: s.narrator_voice,
      characters: characters
        .filter((c) => c.series_id === s.id)
        .map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          voice: c.voice,
          imageUrl: urls.get(c.image_path),
        })),
    })),
  });
}

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: 'Please give your series a name.'}, {status: 400});
  }
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {count} = await supabase.from('series').select('id', {count: 'exact', head: true});
  if ((count ?? 0) >= MAX_SERIES) {
    return NextResponse.json({error: `You can have up to ${MAX_SERIES} series for now.`}, {status: 400});
  }

  const {data, error} = await supabase
    .from('series')
    .insert({
      name: parsed.data.name,
      narrator_voice: parsed.data.narratorVoice,
      style_prompt: FLAT_CARTOON_STYLE,
    })
    .select('id')
    .single();
  if (error || !data) {
    console.error(error);
    return NextResponse.json({error: 'Could not create the series. Please try again.'}, {status: 500});
  }
  return NextResponse.json({id: data.id});
}