// 8d characters route.ts
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {signPaths} from '@/lib/media';
import {MAX_CHARACTERS, NARRATOR_VOICES, VOICE_AGES} from '@/lib/style';

const pngPath = z.string().regex(/^[0-9a-f-]{36}\/characters\/[0-9a-f-]{36}\.png$/);
const Input = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().min(5).max(500),
  imagePath: pngPath,
  voice: z.enum(NARRATOR_VOICES).default('alloy'),
  voiceAge: z.enum(VOICE_AGES).default('adult'),
  discard: z.array(pngPath).max(5).optional(),
});

// All of the person's characters, in one library.
export async function GET() {
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data, error} = await supabase
    .from('characters')
    .select('id,name,description,image_path,voice,voice_age')
    .order('created_at', {ascending: true})
    .limit(100);
  if (error) {
    console.error(error);
    return NextResponse.json({error: 'Could not load your characters.'}, {status: 500});
  }
  const rows = data ?? [];
  const urls = await signPaths(supabase, rows.map((c) => c.image_path as string));
  return NextResponse.json({
    characters: rows.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      voice: c.voice,
      voiceAge: c.voice_age,
      imageUrl: urls.get(c.image_path as string),
    })),
  });
}

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: 'Please give the character a name.'}, {status: 400});
  }
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {name, description, imagePath, voice, voiceAge} = parsed.data;
  if (!imagePath.startsWith(`${user.id}/`)) {
    return NextResponse.json({error: 'That picture is not available.'}, {status: 400});
  }

  const {count} = await supabase.from('characters').select('id', {count: 'exact', head: true});
  if ((count ?? 0) >= MAX_CHARACTERS) {
    return NextResponse.json({error: `You can keep up to ${MAX_CHARACTERS} characters for now.`}, {status: 400});
  }

  const {data: row, error} = await supabase
    .from('characters')
    .insert({name, description, image_path: imagePath, voice, voice_age: voiceAge})
    .select('id,name,description,image_path,voice,voice_age')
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
      voiceAge: row.voice_age,
      imageUrl: urls.get(row.image_path),
    },
  });
}
