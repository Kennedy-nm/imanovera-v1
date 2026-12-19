// 9a voice route.ts
import OpenAI from 'openai';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {createClient} from '@/lib/supabase/server';
import {signPaths} from '@/lib/media';
import {COST, voiceLinesCost} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {CHILD_VOICE_STYLE, NARRATOR_VOICES, SPEECH_STYLES, VOICE_AGES, type SpeechStyle} from '@/lib/style';

const openai = new OpenAI();

// Two ways to call this route:
//  - scenes: one narrator voice reads each scene (explainer, business and teacher videos)
//  - lines: every spoken line has its own voice and mood (story videos)
const Input = z
  .object({
    voice: z.enum(NARRATOR_VOICES).optional(),
    scenes: z
      .array(z.object({id: z.string().max(40), narration: z.string().min(1).max(600)}))
      .min(1)
      .max(12)
      .optional(),
    lines: z
      .array(
        z.object({
          id: z.string().max(40),
          text: z.string().trim().min(1).max(300),
          voice: z.enum(NARRATOR_VOICES),
          emotion: z.string().max(20).nullish(),
          age: z.enum(VOICE_AGES).nullish(),
        }),
      )
      .min(1)
      .max(12)
      .optional(),
  })
  .refine((d) => d.scenes || d.lines);

const TEACHER_STYLE = 'Speak warmly and clearly, like a friendly teacher.';

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: 'Invalid narration text.'}, {status: 400});
  }

  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  let chargeId: string | null = null;
  try {
    const cost = parsed.data.lines
      ? voiceLinesCost(parsed.data.lines.length)
      : (parsed.data.scenes?.length ?? 0) * COST.voiceScene;
    const charge = await spendCredits(user.id, cost, 'voices');
    if (!charge.ok) return notEnoughCredits(charge.balance, cost);
    chargeId = charge.id;

    const {parseBuffer} = await import('music-metadata');

    async function speak(item: {id: string; text: string; voice: (typeof NARRATOR_VOICES)[number]; style: string}) {
      const speech = await openai.audio.speech.create({
        model: 'gpt-4o-mini-tts',
        voice: item.voice,
        input: item.text,
        instructions: item.style,
        response_format: 'mp3',
      });
      const bytes = new Uint8Array(await speech.arrayBuffer());
      const meta = await parseBuffer(bytes, {mimeType: 'audio/mpeg'});
      const audioSec = meta.format.duration ?? 5;

      const audioPath = `${user!.id}/audio/${randomUUID()}.mp3`;
      const {error: uploadError} = await supabase.storage
        .from('assets')
        .upload(audioPath, bytes, {contentType: 'audio/mpeg'});
      if (uploadError) throw uploadError;

      const {error: rowError} = await supabase.from('assets').insert({
        kind: 'narration',
        storage_path: audioPath,
        mime_type: 'audio/mpeg',
        duration_sec: audioSec,
        meta: {sceneId: item.id, voice: item.voice},
      });
      if (rowError) throw rowError;

      return {id: item.id, audioPath, audioSec};
    }

    if (parsed.data.lines) {
      const made = await Promise.all(
        parsed.data.lines.map((l) => {
          const key = (l.emotion ?? 'warm') as SpeechStyle;
          const style = SPEECH_STYLES[key] ?? SPEECH_STYLES.warm;
          return speak({
            id: l.id,
            text: l.text,
            voice: l.voice,
            style: l.age === 'child' ? `${CHILD_VOICE_STYLE} ${style}` : style,
          });
        }),
      );
      const urls = await signPaths(supabase, made.map((m) => m.audioPath));
      return NextResponse.json({lines: made.map((m) => ({...m, audioUrl: urls.get(m.audioPath)}))});
    }

    const voice = parsed.data.voice ?? 'alloy';
    const made = await Promise.all(
      (parsed.data.scenes ?? []).map((scene) =>
        speak({id: scene.id, text: scene.narration, voice, style: TEACHER_STYLE}),
      ),
    );
    const urls = await signPaths(supabase, made.map((m) => m.audioPath));
    return NextResponse.json({scenes: made.map((m) => ({...m, audioUrl: urls.get(m.audioPath)}))});
  } catch (e) {
    await refundCredits(chargeId);
    console.error(e);
    return NextResponse.json({error: 'Could not create the voices right now. Please try again.'}, {status: 500});
  }
}
