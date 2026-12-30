// 15a assistant chat route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {PRODUCT_COLUMNS, uuidLike, type ProductRow} from '@/lib/products';
import {HONESTY, productContext} from '@/lib/marketing';

export const maxDuration = 60;

const anthropic = new Anthropic();
const Input = z.object({productId: z.string().regex(uuidLike), message: z.string().trim().min(1).max(2000)});
const HISTORY = 20;

const SYSTEM =
  'You are the AI Marketing Assistant inside Imanovera. You help people who sell digital products (software, apps, eBooks, courses, templates, plugins) ' +
  'and who have no marketing or video experience. Answer in simple, friendly, plain English, in short paragraphs or a short list. ' +
  'Be practical: say what to make, why, and the next step. Imanovera can create marketing videos (widescreen and vertical) in its Content Studio; ' +
  'say that when a video would help, but do not claim features it does not have, and do not promise publishing to social media. ' +
  HONESTY +
  'If the owner asks you to change something you cannot see (for example a script that does not exist yet), say what you would change and ask them to share the text.';

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please type a question.'}, {status: 400});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {productId, message} = parsed.data;
  const {data: found} = await supabase.from('products').select(PRODUCT_COLUMNS).eq('id', productId).maybeSingle();
  const product = found as ProductRow | null;
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  const {data: saved} = await supabase
    .from('marketing_recommendations')
    .select('title')
    .eq('product_id', productId)
    .eq('status', 'saved');
  const {data: past} = await supabase
    .from('assistant_messages')
    .select('role,content')
    .eq('product_id', productId)
    .order('created_at', {ascending: false})
    .limit(HISTORY);
  const history = (past ?? []).reverse() as {role: 'user' | 'assistant'; content: string}[];

  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(user.id, COST.assistantMessage, 'assistant message', productId);
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.assistantMessage);
    chargeId = charge.id;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 1200,
      system: `${SYSTEM}\n\nWhat you know about the product the owner is asking about:\n${productContext(product, saved ?? [])}`,
      messages: [...history.map((m) => ({role: m.role, content: m.content})), {role: 'user' as const, content: message}],
    });
    const reply = response.content
      .filter((b): b is Anthropic.Messages.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim();
    if (!reply) throw new Error('Empty reply');

    const {error} = await supabase.from('assistant_messages').insert([
      {product_id: productId, owner_id: user.id, role: 'user', content: message},
      {product_id: productId, owner_id: user.id, role: 'assistant', content: reply},
    ]);
    if (error) console.error('saving chat failed', error.message);
    return NextResponse.json({reply});
  } catch (e) {
    console.error('assistant chat failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'The assistant could not answer. Your credit was returned. Please try again.'}, {status: 502});
  }
}
