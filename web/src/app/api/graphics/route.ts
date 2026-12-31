// 20a graphics route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {PRODUCT_COLUMNS, uuidLike, type ProductRow} from '@/lib/products';
import {HONESTY, productContext} from '@/lib/marketing';
import {readableOn} from '@/lib/scripts';
import {makeBackground} from '@/lib/graphicBg';
import {AiCopy, buildLayers, CreateInput, defaultTemplate, PRESETS, PURPOSES, type SpecT} from '@/lib/graphics';

export const maxDuration = 120;

const anthropic = new Anthropic();

const tool = {
  name: 'save_graphic',
  description: 'Save the words and design choices for the marketing graphic.',
  input_schema: {
    type: 'object' as const,
    properties: {
      headline: {type: 'string', description: 'The main words. Punchy, at most 7 words, no quotation marks.'},
      sub: {type: 'string', description: 'One supporting line, at most 14 words. Empty string if not needed.'},
      cta: {type: 'string', description: 'A call to action button label, at most 4 words, or an empty string.'},
      badge: {type: 'string', description: 'A tiny label above the headline, at most 3 words (for example NEW or FREE TRIAL only if true), or an empty string.'},
      backgroundColor: {type: 'string', description: 'A dark or strong background colour as #rrggbb that suits the product (only used if the owner has no brand colours).'},
      accentColor: {type: 'string', description: 'A bright accent colour as #rrggbb for the button and badge (only used if the owner has no brand colours).'},
      backgroundPrompt: {type: 'string', description: 'A short description of calm abstract background art that suits the product. No text, no people.'},
    },
    required: ['headline', 'sub', 'cta', 'badge', 'backgroundPrompt'],
  },
};

export async function GET(req: Request) {
  const productId = new URL(req.url).searchParams.get('productId') ?? '';
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  let q = supabase.from('graphics').select('id,product_id,title,preset,updated_at').order('updated_at', {ascending: false}).limit(100);
  if (uuidLike.test(productId)) q = q.eq('product_id', productId);
  const {data, error} = await q;
  if (error) return NextResponse.json({error: 'Could not load your graphics.'}, {status: 500});
  return NextResponse.json({graphics: data});
}

export async function POST(req: Request) {
  const parsed = CreateInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check the graphic details.'}, {status: 400});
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

  const {data: assets} = await supabase
    .from('product_assets')
    .select('kind,path')
    .eq('product_id', input.productId)
    .order('created_at', {ascending: true});
  const own = (assets ?? []).filter((a) => (a.path as string).startsWith(`${user.id}/`));
  const heroPath = input.useScreenshot ? ((own.find((a) => a.kind === 'screenshot') ?? own.find((a) => a.kind === 'photo'))?.path as string | undefined) ?? null : null;
  const logoPath = (own.find((a) => a.kind === 'logo')?.path as string | undefined) ?? null;

  const preset = PRESETS[input.preset];
  const purpose = PURPOSES.find((p) => p.id === input.purpose)?.label ?? 'Promote the product';

  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(user.id, COST.graphic, 'graphic', input.productId);
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.graphic);
    chargeId = charge.id;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 1200,
      system:
        'You write the words for a marketing graphic (thumbnail, social post, banner or poster) for a digital product. The words must be short, clear and true. ' +
        `The graphic is a ${preset.label} (${preset.width} by ${preset.height}). Its purpose: ${purpose}. ` +
        'Use "NEW", "FREE" or similar badges only if the information given says so; otherwise leave the badge empty or use a neutral word. ' +
        HONESTY +
        'You must respond by calling the save_graphic tool.',
      tools: [tool],
      messages: [
        {
          role: 'user',
          content: `${productContext(product, [])}\n\n${input.brief ? `What the owner wants to say: ${input.brief}\n\n` : ''}Create the graphic words now by calling save_graphic.`,
        },
      ],
    });
    const block = response.content.find(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'save_graphic',
    );
    if (!block) throw new Error('No design returned');
    const ai = AiCopy.parse(block.input);

    // Brand colours win over the AI's suggestion.
    const brand = product.brand_colours;
    let bgColor = brand[0] ?? ai.backgroundColor ?? '#14213d';
    const accent = brand[1] ?? ai.accentColor ?? '#ffd166';

    // The background picture is a separate, optional charge, so a failed picture never costs the words.
    let bgPath: string | null = null;
    let bgNote: string | null = null;
    if (input.withBackground) {
      let bgCharge: string | null = null;
      try {
        const c = await spendCredits(user.id, COST.graphicBackground, 'graphic background', input.productId);
        if (!c.ok) {
          bgNote = 'There were not enough credits for the background picture, so it was left out.';
        } else {
          bgCharge = c.id;
          bgPath = await makeBackground(user.id, input.preset, ai.backgroundPrompt || product.name);
        }
      } catch (e) {
        console.error('graphic background failed', e);
        await refundCredits(bgCharge);
        bgNote = 'The background picture did not work this time (your credits for it were returned). You can try again in the editor.';
        bgPath = null;
      }
    }

    const template = defaultTemplate(input.preset, !!heroPath);
    const size = {width: preset.width, height: preset.height};
    const layers = buildLayers(
      template,
      size,
      {headline: ai.headline, sub: ai.sub, cta: ai.cta, badge: ai.badge},
      {bg: bgColor, accent, text: bgPath ? '#ffffff' : readableOn(bgColor)},
      {heroPath, logoPath},
    );
    const spec: SpecT = {
      ...size,
      background: {color: bgColor, color2: null, imagePath: bgPath, overlay: bgPath ? 0.45 : 0},
      layers,
      meta: {template, accent, heroPath, logoPath},
    };

    const {data, error} = await supabase
      .from('graphics')
      .insert({
        owner_id: user.id,
        product_id: input.productId,
        title: ai.headline.slice(0, 100) || `${product.name} graphic`,
        preset: input.preset,
        purpose: input.purpose,
        spec,
        bg_prompt: ai.backgroundPrompt || null,
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'save failed');
    return NextResponse.json({id: data.id, note: bgNote});
  } catch (e) {
    console.error('graphic failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'Could not make the graphic. Your credits were returned. Please try again.'}, {status: 502});
  }
}
