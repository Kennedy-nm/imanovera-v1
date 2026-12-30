// 16a scripts route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {PRODUCT_COLUMNS, uuidLike, type ProductRow} from '@/lib/products';
import {HONESTY, productContext} from '@/lib/marketing';
import {AiSections, GenerateInput, PLATFORMS, TONES} from '@/lib/scripts';

export const maxDuration = 90;

const anthropic = new Anthropic();

const tool = {
  name: 'save_script',
  description: 'Save the finished marketing script.',
  input_schema: {
    type: 'object' as const,
    properties: {
      title: {type: 'string', description: 'Short working title of the video'},
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: {type: 'string', description: 'For example Hook, Introduction, Problem, Product, Benefits, Demonstration, Conclusion, Call to action'},
            text: {type: 'string', description: 'The words the narrator says in this section'},
          },
          required: ['label', 'text'],
        },
      },
    },
    required: ['title', 'sections'],
  },
};

export async function GET(req: Request) {
  const productId = new URL(req.url).searchParams.get('productId') ?? '';
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  let q = supabase
    .from('scripts')
    .select('id,product_id,title,format,script_status,storyboard_status,updated_at')
    .order('updated_at', {ascending: false})
    .limit(100);
  if (uuidLike.test(productId)) q = q.eq('product_id', productId);
  const {data, error} = await q;
  if (error) return NextResponse.json({error: 'Could not load your scripts.'}, {status: 500});
  return NextResponse.json({scripts: data});
}

export async function POST(req: Request) {
  const parsed = GenerateInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check the script details.'}, {status: 400});
  const input = parsed.data;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: found} = await supabase.from('products').select(PRODUCT_COLUMNS).eq('id', input.productId).maybeSingle();
  const product = found as ProductRow | null;
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});
  if (product.description.trim().length < 10 && !product.analysis) {
    return NextResponse.json({error: 'Please describe the product or run the AI analysis first.'}, {status: 400});
  }

  let rec: {title: string; purpose: string; audience: string; key_message: string; call_to_action: string} | null = null;
  if (input.recommendationId) {
    const {data} = await supabase
      .from('marketing_recommendations')
      .select('title,purpose,audience,key_message,call_to_action')
      .eq('id', input.recommendationId)
      .eq('product_id', input.productId)
      .maybeSingle();
    rec = data;
    if (!rec) return NextResponse.json({error: 'That video idea was not found.'}, {status: 404});
  }

  const words = Math.round(input.targetSeconds * 2.4);
  const tone = TONES.find((t) => t.id === input.tone)?.label ?? 'Friendly';
  const platform = PLATFORMS.find((p) => p.id === input.platform)?.label ?? 'YouTube';
  const system =
    'You write marketing video scripts for people who sell digital products and have no marketing or video experience. ' +
    `Write the narration only: what the narrator says. About ${words} words in total for a video of about ${input.targetSeconds} seconds. ` +
    'Divide it into 4 to 8 sections, for example an opening hook, introduction, problem, product, benefits or demonstration, conclusion and call to action. ' +
    'Not every section is needed. Short sentences, easy to speak aloud, no jargon. ' +
    `Tone: ${tone}. Platform: ${platform}${input.format === 'portrait' ? ' (vertical video: open with a strong hook in the first sentence)' : ''}. ` +
    `Write in ${input.language}. ` +
    HONESTY +
    'You must respond by calling the save_script tool.';

  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(user.id, COST.script, 'script', input.productId);
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.script);
    chargeId = charge.id;

    const brief = [
      rec ? `Video idea: ${rec.title}\nPurpose: ${rec.purpose}\nAudience: ${rec.audience}\nKey message: ${rec.key_message}\nCall to action: ${rec.call_to_action}` : '',
      input.title ? `Working title: ${input.title}` : '',
      input.objective ? `What the owner wants this video to do: ${input.objective}` : '',
    ].filter(Boolean).join('\n');

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 3000,
      system,
      tools: [tool],
      messages: [
        {role: 'user', content: `${productContext(product, [])}\n\n${brief || 'Write a good introduction video.'}\n\nWrite the script now by calling save_script.`},
      ],
    });
    const block = response.content.find(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'save_script',
    );
    if (!block) throw new Error('No script returned');
    const out = AiSections.parse(block.input);

    const {data, error} = await supabase
      .from('scripts')
      .insert({
        owner_id: user.id,
        product_id: input.productId,
        recommendation_id: input.recommendationId ?? null,
        title: input.title || rec?.title || out.title,
        format: input.format,
        tone: input.tone,
        platform: input.platform,
        language: input.language,
        target_seconds: input.targetSeconds,
        sections: out.sections.map((s, i) => ({id: `p${i + 1}`, label: s.label, text: s.text})),
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'save failed');
    return NextResponse.json({id: data.id});
  } catch (e) {
    console.error('script failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'Could not write the script. Your credits were returned. Please try again.'}, {status: 502});
  }
}
