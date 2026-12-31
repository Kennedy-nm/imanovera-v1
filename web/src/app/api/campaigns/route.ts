// 22a campaigns route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {PRODUCT_COLUMNS, type ProductRow} from '@/lib/products';
import {HONESTY, productContext} from '@/lib/marketing';
import {addDays, AiPlan, CAMPAIGN_COLUMNS, CreateInput, ITEM_COLUMNS} from '@/lib/campaigns';

export const maxDuration = 120;

const anthropic = new Anthropic();

const tool = {
  name: 'save_plan',
  description: 'Save the dated content plan for the campaign.',
  input_schema: {
    type: 'object' as const,
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            kind: {type: 'string', enum: ['video', 'graphic', 'social', 'note']},
            title: {type: 'string', description: 'What to make or do, in plain words.'},
            notes: {type: 'string', description: 'One or two sentences on the idea or angle.'},
            platform: {type: 'string', description: 'Platform such as YouTube, TikTok, Instagram, LinkedIn, or an empty string.'},
            dayOffset: {type: 'integer', description: 'Days after the campaign start, 0 is the first day.'},
          },
          required: ['kind', 'title', 'notes', 'platform', 'dayOffset'],
        },
      },
    },
    required: ['items'],
  },
};

export async function GET() {
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  const {data, error} = await supabase.from('campaigns').select(CAMPAIGN_COLUMNS).order('start_date', {ascending: false}).limit(100);
  if (error) return NextResponse.json({error: 'Could not load your campaigns.'}, {status: 500});
  const {data: items} = await supabase.from('campaign_items').select(ITEM_COLUMNS).eq('done', false).order('planned_date', {ascending: true}).limit(500);
  return NextResponse.json({campaigns: data, openItems: items ?? []});
}

export async function POST(req: Request) {
  const parsed = CreateInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check the campaign details.'}, {status: 400});
  const input = parsed.data;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: found} = await supabase.from('products').select(PRODUCT_COLUMNS).eq('id', input.productId).maybeSingle();
  const product = found as ProductRow | null;
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  const endDate = addDays(input.startDate, input.weeks * 7 - 1);
  let chargeId: string | null = null;
  try {
    let plan: ReturnType<typeof AiPlan.parse> | null = null;
    if (input.withPlan) {
      const charge = await spendCredits(user.id, COST.campaignPlan, 'campaign plan', input.productId);
      if (!charge.ok) return notEnoughCredits(charge.balance, COST.campaignPlan);
      chargeId = charge.id;
      const response = await anthropic.messages.create({
        model: 'claude-sonnet-5-5',
        max_tokens: 4000,
        system:
          'You plan a realistic content calendar for promoting a digital product, for one owner who makes everything themselves. ' +
          'Mix videos, graphics and social posts, spread them over the weeks (not every day), start with the most useful pieces, and keep the total doable (about 3 to 5 items a week). ' +
          'Make no promises about results. ' + HONESTY +
          'You must respond by calling the save_plan tool.',
        tools: [tool],
        messages: [
          {
            role: 'user',
            content:
              `${productContext(product, [])}\n\nCampaign name: ${input.name}\nGoal: ${input.goal || '(not given)'}\n` +
              `Length: ${input.weeks} week(s), so dayOffset runs from 0 to ${input.weeks * 7 - 1}.\n\nCall save_plan now.`,
          },
        ],
      });
      const block = response.content.find(
        (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'save_plan',
      );
      if (!block) throw new Error('No plan returned');
      plan = AiPlan.parse(block.input);
    }

    const {data: camp, error} = await supabase
      .from('campaigns')
      .insert({owner_id: user.id, product_id: input.productId, name: input.name, goal: input.goal ?? '', start_date: input.startDate, end_date: endDate, status: 'draft'})
      .select('id')
      .single();
    if (error || !camp) throw new Error(error?.message ?? 'save failed');

    if (plan) {
      const rows = plan.items
        .filter((i) => i.dayOffset <= input.weeks * 7 - 1)
        .map((i) => ({
          owner_id: user.id,
          campaign_id: camp.id,
          kind: i.kind,
          title: i.title,
          notes: i.notes,
          platform: i.platform,
          planned_date: addDays(input.startDate, i.dayOffset),
        }));
      if (rows.length > 0) {
        const {error: e2} = await supabase.from('campaign_items').insert(rows);
        if (e2) {
          await supabase.from('campaigns').delete().eq('id', camp.id);
          throw new Error(e2.message);
        }
      }
    }
    return NextResponse.json({id: camp.id});
  } catch (e) {
    console.error('campaign failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'Could not create the campaign. Any credits were returned. Please try again.'}, {status: 502});
  }
}
