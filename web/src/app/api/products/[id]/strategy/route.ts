// 15a products strategy route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {PRODUCT_COLUMNS, uuidLike, type ProductRow} from '@/lib/products';
import {HONESTY, productContext, Strategy} from '@/lib/marketing';

export const maxDuration = 90;

const anthropic = new Anthropic();

const SYSTEM =
  'You write a basic, practical marketing strategy for a digital product, for an owner with no marketing experience and a small budget. ' +
  'Cover positioning, target audience, customer problems, main selling points, the best marketing channels (YouTube, YouTube Shorts, Instagram, ' +
  'Facebook, TikTok, LinkedIn: only those that suit this product, with a reason), recommended content types, a realistic publishing frequency and calls to action. ' +
  'In "notes" list what the owner should confirm or find out. ' +
  HONESTY +
  'You must respond by calling the save_strategy tool.';

const list = (d: string) => ({type: 'array', items: {type: 'string'}, description: d});
const tool = {
  name: 'save_strategy',
  description: 'Save the marketing strategy.',
  input_schema: {
    type: 'object' as const,
    properties: {
      positioning: {type: 'string', description: 'How to position the product in one short paragraph'},
      audience: {type: 'string', description: 'Who to aim at'},
      customerProblems: list('Customer problems to talk about'),
      sellingPoints: list('Main selling points that are supported by the information'),
      channels: {
        type: 'array',
        items: {
          type: 'object',
          properties: {name: {type: 'string'}, why: {type: 'string'}},
          required: ['name', 'why'],
        },
      },
      contentTypes: list('Content types to make'),
      frequency: {type: 'string', description: 'A realistic publishing frequency'},
      callsToAction: list('Calls to action to use'),
      notes: list('Things to confirm or find out'),
    },
    required: ['positioning', 'audience', 'customerProblems', 'sellingPoints', 'channels', 'contentTypes', 'frequency', 'callsToAction', 'notes'],
  },
};

export async function POST(_req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  if (!uuidLike.test(id)) return NextResponse.json({error: 'Product not found.'}, {status: 404});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: found} = await supabase.from('products').select(PRODUCT_COLUMNS).eq('id', id).maybeSingle();
  const product = found as ProductRow | null;
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});
  if (product.description.trim().length < 10 && !product.analysis) {
    return NextResponse.json({error: 'Please describe the product or run the AI analysis first.'}, {status: 400});
  }

  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(user.id, COST.strategy, 'strategy', id);
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.strategy);
    chargeId = charge.id;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 3000,
      system: SYSTEM,
      tools: [tool],
      messages: [{role: 'user', content: `${productContext(product, [])}\n\nWrite the strategy now by calling save_strategy.`}],
    });
    const block = response.content.find(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'save_strategy',
    );
    if (!block) throw new Error('No strategy returned');
    const strategy = Strategy.parse(block.input);

    const {error} = await supabase
      .from('marketing_strategies')
      .upsert({product_id: id, owner_id: user.id, strategy, updated_at: new Date().toISOString()});
    if (error) throw new Error(error.message);
    return NextResponse.json({strategy});
  } catch (e) {
    console.error('strategy failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'Could not write the strategy. Your credits were returned. Please try again.'}, {status: 502});
  }
}
