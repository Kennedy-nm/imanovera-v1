// 17a plan route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {FORMATS, PORTRAIT_PLANNER_NOTE, parseFormat} from '@/lib/format';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';

const client = new Anthropic();

const Input = z.object({
  idea: z.string().min(10).max(1000),
  audience: z.string().max(100).default('general audience'),
  format: z.enum(['landscape', 'portrait', 'square']).default('landscape'),
});

const PlanFromAI = z.object({
  title: z.string(),
  scenes: z
    .array(
      z.object({
        title: z.string(),
        narration: z.string(),
        durationSec: z.number().min(3).max(15),
        visualIdea: z.string(),
      }),
    )
    .min(3)
    .max(12),
});

const palette = [
  ['#1e6fd9', '#ffffff'],
  ['#5b8def', '#ffffff'],
  ['#3b4a63', '#ffffff'],
  ['#2e8b57', '#ffffff'],
  ['#c2571a', '#ffffff'],
  ['#6a3fa0', '#ffffff'],
];

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: 'Please describe your idea in 10 to 1000 characters.'}, {status: 400});
  }
  const {idea, audience} = parsed.data;
  const format = parseFormat(parsed.data.format);

  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(auth.user.id, COST.plan, 'plan');
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.plan);
    chargeId = charge.id;

    const response = await client.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 3000,
      system:
        (format === 'portrait' ? PORTRAIT_PLANNER_NOTE.trim() + ' ' : '') +
        'You plan short explainer videos for people who are not video experts. ' +
        'Always respond by calling the save_plan tool exactly once, and write nothing else. ' +
        'Create a clear, accurate, engaging plan of 5 to 8 scenes. Never invent statistics or facts. ' +
        'Write narration in plain English suited to the audience, 1 to 3 short sentences per scene. ' +
        'Picture ideas must be friendly and safe for all ages: avoid blood, injuries, close-up anatomy, weapons, banknotes, real people and real brands. Show ideas with simple diagrams, objects, scenery or cartoon characters instead.',
        tools: [
        {
          name: 'save_plan',
          description: 'Save the video plan.',
          input_schema: {
            type: 'object',
            properties: {
              title: {type: 'string'},
              scenes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: {type: 'string', description: 'Short on-screen heading, max 8 words'},
                    narration: {type: 'string', description: 'What the narrator says in this scene'},
                    durationSec: {type: 'number', description: 'Scene length in seconds, 4 to 12'},
                    visualIdea: {type: 'string', description: 'What picture would illustrate this scene'},
                  },
                  required: ['title', 'narration', 'durationSec', 'visualIdea'],
                },
              },
            },
            required: ['title', 'scenes'],
          },
        },
      ],
      
      messages: [{role: 'user', content: `Idea: ${idea}\nAudience: ${audience}`}],
    });

    const block = response.content.find((b) => b.type === 'tool_use');
    if (!block || block.type !== 'tool_use') throw new Error('No plan returned');
    const ai = PlanFromAI.parse(block.input);

    const plan = {
      title: ai.title,
      fps: 30,
      width: FORMATS[format].width,
      height: FORMATS[format].height,
      scenes: ai.scenes.map((s, i) => ({
        id: `s${i + 1}`,
        ...s,
        background: palette[i % palette.length][0],
        textColor: palette[i % palette.length][1],
      })),
    };
    return NextResponse.json({plan});
  } catch (e) {
    await refundCredits(chargeId);
    console.error(e);
    return NextResponse.json({error: 'Could not create a plan right now. Please try again.'}, {status: 500});
  }
}