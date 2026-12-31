// 21a social route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {PRODUCT_COLUMNS, uuidLike, type ProductRow} from '@/lib/products';
import {HONESTY, productContext} from '@/lib/marketing';
import {SCRIPT_COLUMNS, scriptText, type ScriptRow} from '@/lib/scripts';
import {AiPosts, cleanTag, CreateInput, SOCIAL, SOCIAL_COLUMNS} from '@/lib/social';

export const maxDuration = 120;

const anthropic = new Anthropic();

const tool = {
  name: 'save_posts',
  description: 'Save the ready-to-paste post text for each platform.',
  input_schema: {
    type: 'object' as const,
    properties: {
      posts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            platform: {type: 'string', enum: Object.keys(SOCIAL)},
            title: {type: 'string', description: 'The title or first line. Respect the platform limit.'},
            description: {type: 'string', description: 'The caption or description, in the platform style. Respect the platform limit.'},
            hashtags: {type: 'array', items: {type: 'string'}, description: 'Hashtags without the # sign, no spaces. Respect the platform count.'},
          },
          required: ['platform', 'title', 'description', 'hashtags'],
        },
      },
    },
    required: ['posts'],
  },
};

export async function GET(req: Request) {
  const productId = new URL(req.url).searchParams.get('productId') ?? '';
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  let q = supabase.from('social_posts').select(SOCIAL_COLUMNS).order('updated_at', {ascending: false}).limit(200);
  if (uuidLike.test(productId)) q = q.eq('product_id', productId);
  const {data, error} = await q;
  if (error) return NextResponse.json({error: 'Could not load your posts.'}, {status: 500});
  return NextResponse.json({posts: data});
}

export async function POST(req: Request) {
  const parsed = CreateInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check the details.'}, {status: 400});
  const input = parsed.data;
  const platforms = [...new Set(input.platforms)];
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: found} = await supabase.from('products').select(PRODUCT_COLUMNS).eq('id', input.productId).maybeSingle();
  const product = found as ProductRow | null;
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  let script: ScriptRow | null = null;
  if (input.scriptId) {
    const {data} = await supabase.from('scripts').select(SCRIPT_COLUMNS).eq('id', input.scriptId).eq('product_id', input.productId).maybeSingle();
    script = data as ScriptRow | null;
    if (!script) return NextResponse.json({error: 'Script not found.'}, {status: 404});
  }
  if (input.graphicId) {
    const {data} = await supabase.from('graphics').select('id').eq('id', input.graphicId).eq('product_id', input.productId).maybeSingle();
    if (!data) return NextResponse.json({error: 'Graphic not found.'}, {status: 404});
  }

  const rules = platforms
    .map((p) => `- ${p}: title up to ${SOCIAL[p].title} characters, description up to ${SOCIAL[p].description} characters, at most ${SOCIAL[p].tags} hashtags`)
    .join('\n');

  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(user.id, COST.social, 'social posts', input.productId);
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.social);
    chargeId = charge.id;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 4000,
      system:
        'You write post text for a digital product, ready to paste into each social platform, in the style people use there ' +
        '(YouTube: searchable title and a helpful description; TikTok and Instagram: short, hooky captions; LinkedIn: professional and plain; X: very short; Facebook: friendly). ' +
        'Include the product link only if one is given in the information. Never invent testimonials, numbers, awards or results. ' +
        HONESTY +
        'You must respond by calling the save_posts tool with exactly one post per requested platform.',
      tools: [tool],
      messages: [
        {
          role: 'user',
          content:
            `${productContext(product, [])}\n\n` +
            (script ? `The video these posts go with (script):\n${scriptText(script.sections)}\n\n` : '') +
            (input.brief ? `Extra notes from the owner: ${input.brief}\n\n` : '') +
            `Write one post for each of these platforms and respect the limits:\n${rules}\n\nCall save_posts now.`,
        },
      ],
    });
    const block = response.content.find(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'save_posts',
    );
    if (!block) throw new Error('No posts returned');
    const ai = AiPosts.parse(block.input);

    const rows = platforms.flatMap((platform) => {
      const p = ai.posts.find((x) => x.platform === platform);
      if (!p) return [];
      const lim = SOCIAL[platform];
      const tags = [...new Set(p.hashtags.map(cleanTag).filter(Boolean))].slice(0, lim.tags);
      return [
        {
          owner_id: user.id,
          product_id: input.productId,
          script_id: script?.id ?? null,
          graphic_id: input.graphicId ?? null,
          platform,
          title: p.title.slice(0, lim.title),
          description: p.description.slice(0, lim.description),
          hashtags: tags,
        },
      ];
    });
    if (rows.length === 0) throw new Error('Empty');
    const {error} = await supabase.from('social_posts').insert(rows);
    if (error) throw new Error(error.message);
    return NextResponse.json({count: rows.length});
  } catch (e) {
    console.error('social failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'Could not write the posts. Your credits were returned. Please try again.'}, {status: 502});
  }
}
