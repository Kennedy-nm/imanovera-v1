// 15a products recommend route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {PRODUCT_COLUMNS, uuidLike, type ProductRow} from '@/lib/products';
import {HONESTY, productContext, RecommendationList, REC_COLUMNS} from '@/lib/marketing';

export const maxDuration = 90;

const anthropic = new Anthropic();

const SYSTEM =
  'You recommend marketing videos for a digital product (software, app, eBook, course, template or plugin). Suggest 5 to 7 different videos that ' +
  'fit THIS product, for example an introduction, a problem and solution video, a feature demonstration, a walkthrough, a tutorial, answers to ' +
  'common questions, a use-case story or an announcement. Mix long videos (YouTube) and short vertical ones where it makes sense. ' +
  'For each, give a clear title, its purpose, the target audience, the recommended format and length, the key message, a call to action and the reason ' +
  'you recommend it. Do not repeat videos the owner already chose. ' +
  HONESTY +
  'You must respond by calling the save_recommendations tool.';

const s = (description: string) => ({type: 'string', description});
const tool = {
  name: 'save_recommendations',
  description: 'Save the recommended marketing videos.',
  input_schema: {
    type: 'object' as const,
    properties: {
      recommendations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: s('Content title'),
            purpose: s('What the video is for'),
            audience: s('Who it targets'),
            format: s('For example: Widescreen YouTube explainer, or Vertical short'),
            durationSec: {type: 'number', description: 'Suggested length in seconds'},
            keyMessage: s('The one message viewers should remember'),
            callToAction: s('What viewers should do next'),
            reason: s('Why this video is a good idea for this product'),
          },
          required: ['title', 'purpose', 'audience', 'format', 'durationSec', 'keyMessage', 'callToAction', 'reason'],
        },
      },
    },
    required: ['recommendations'],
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

  const {data: saved} = await supabase
    .from('marketing_recommendations')
    .select('title')
    .eq('product_id', id)
    .eq('status', 'saved');

  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(user.id, COST.recommendations, 'recommendations', id);
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.recommendations);
    chargeId = charge.id;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 3500,
      system: SYSTEM,
      tools: [tool],
      messages: [
        {
          role: 'user',
          content: `${productContext(product, saved ?? [])}\n\nRecommend marketing videos now by calling save_recommendations.`,
        },
      ],
    });
    const block = response.content.find(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'save_recommendations',
    );
    if (!block) throw new Error('No recommendations returned');
    const out = RecommendationList.parse(block.input);

    // Old suggestions that were neither saved nor dismissed are replaced by the new ones.
    await supabase.from('marketing_recommendations').delete().eq('product_id', id).eq('status', 'suggested');
    const {error} = await supabase.from('marketing_recommendations').insert(
      out.recommendations.map((r) => ({
        product_id: id,
        owner_id: user.id,
        title: r.title,
        purpose: r.purpose,
        audience: r.audience,
        format: r.format,
        duration_sec: r.durationSec,
        key_message: r.keyMessage,
        call_to_action: r.callToAction,
        reason: r.reason,
      })),
    );
    if (error) throw new Error(error.message);

    const {data} = await supabase
      .from('marketing_recommendations')
      .select(REC_COLUMNS)
      .eq('product_id', id)
      .neq('status', 'dismissed')
      .order('created_at', {ascending: false});
    return NextResponse.json({recommendations: data ?? []});
  } catch (e) {
    console.error('recommendations failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'Could not make recommendations. Your credits were returned. Please try again.'}, {status: 502});
  }
}
