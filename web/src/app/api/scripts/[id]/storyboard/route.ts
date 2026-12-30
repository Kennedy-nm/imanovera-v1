// 16a scripts storyboard route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {uuidLike} from '@/lib/products';
import {HONESTY} from '@/lib/marketing';
import {AiScenes, SCRIPT_COLUMNS, scriptText, type ScriptRow} from '@/lib/scripts';

export const maxDuration = 60;

const anthropic = new Anthropic();

const s = (d: string) => ({type: 'string', description: d});
const tool = {
  name: 'save_storyboard',
  description: 'Save the storyboard.',
  input_schema: {
    type: 'object' as const,
    properties: {
      scenes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            narration: s('The exact script words spoken in this scene'),
            visual: s('What the viewer sees: a clear picture description, safe for all ages'),
            animation: s('Simple movement, for example slow zoom in, slide, fade, text reveal'),
            overlay: s('Short on-screen heading, at most 6 words'),
            durationSec: {type: 'number', description: 'Seconds, 4 to 15'},
            audio: s('Sound or music note, for example soft background music, or none'),
          },
          required: ['narration', 'visual', 'animation', 'overlay', 'durationSec', 'audio'],
        },
      },
    },
    required: ['scenes'],
  },
};

export async function POST(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  if (!uuidLike.test(id)) return NextResponse.json({error: 'Script not found.'}, {status: 404});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: found} = await supabase.from('scripts').select(SCRIPT_COLUMNS).eq('id', id).maybeSingle();
  const script = found as ScriptRow | null;
  if (!script) return NextResponse.json({error: 'Script not found.'}, {status: 404});
  if (script.script_status !== 'approved') {
    return NextResponse.json({error: 'Please approve the script first.'}, {status: 400});
  }

  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(user.id, COST.storyboard, 'storyboard', id);
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.storyboard);
    chargeId = charge.id;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 3500,
      system:
        'You turn an approved marketing video script into a storyboard of 5 to 12 scenes. Split the script by meaning, and keep the narration wording of the script: ' +
        'do not add new claims or sentences. For each scene describe the picture, a simple animation, a short on-screen heading, the duration and an audio note. ' +
        'Pictures must be friendly and safe for all ages: simple scenes, objects, diagrams or illustrations. Never ask for real people, real brands, logos or trademarks. ' +
        `The video is ${script.format === 'portrait' ? 'vertical (9:16): keep the main subject centred and text short' : 'widescreen (16:9)'}. ` +
        HONESTY +
        'You must respond by calling the save_storyboard tool.',
      tools: [tool],
      messages: [{role: 'user', content: `Approved script:\n${scriptText(script.sections)}\n\nCreate the storyboard by calling save_storyboard.`}],
    });
    const block = response.content.find(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'save_storyboard',
    );
    if (!block) throw new Error('No storyboard returned');
    const out = AiScenes.parse(block.input);
    const storyboard = out.scenes.map((sc, i) => ({id: `sc${i + 1}`, ...sc}));

    const {error} = await supabase
      .from('scripts')
      .update({storyboard, storyboard_status: 'draft', updated_at: new Date().toISOString()})
      .eq('id', id);
    if (error) throw new Error(error.message);
    return NextResponse.json({storyboard});
  } catch (e) {
    console.error('storyboard failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'Could not make the storyboard. Your credits were returned. Please try again.'}, {status: 502});
  }
}
