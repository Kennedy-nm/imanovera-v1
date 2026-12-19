// 8d voice sample route.ts
import OpenAI from 'openai';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {CHILD_VOICE_STYLE, NARRATOR_VOICES, SPEECH_STYLES, VOICE_AGES, VOICE_SAMPLE_TEXT} from '@/lib/style';

const openai = new OpenAI();

const Input = z.object({
  voice: z.enum(NARRATOR_VOICES),
  age: z.enum(VOICE_AGES).default('adult'),
});

// A short sample so you can hear a voice before choosing it. Nothing is saved.
export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Invalid voice.'}, {status: 400});

  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  try {
    const instructions =
      (parsed.data.age === 'child' ? `${CHILD_VOICE_STYLE} ` : '') + SPEECH_STYLES.cheerful;
    const speech = await openai.audio.speech.create({
      model: 'gpt-4o-mini-tts',
      voice: parsed.data.voice,
      input: VOICE_SAMPLE_TEXT,
      instructions,
      response_format: 'mp3',
    });
    const bytes = new Uint8Array(await speech.arrayBuffer());
    return new Response(bytes, {headers: {'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store'}});
  } catch (e) {
    console.error(e);
    return NextResponse.json({error: 'Could not play the sample right now.'}, {status: 500});
  }
}
