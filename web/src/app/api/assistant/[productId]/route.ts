// 15a assistant productId route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {uuidLike} from '@/lib/products';
import {REC_COLUMNS} from '@/lib/marketing';

export async function GET(_req: Request, {params}: {params: Promise<{productId: string}>}) {
  const {productId} = await params;
  if (!uuidLike.test(productId)) return NextResponse.json({error: 'Product not found.'}, {status: 404});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: product} = await supabase.from('products').select('id,name,analysis_at').eq('id', productId).maybeSingle();
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  const [messages, recs, strategy] = await Promise.all([
    supabase
      .from('assistant_messages')
      .select('id,role,content,created_at')
      .eq('product_id', productId)
      .order('created_at', {ascending: true})
      .limit(200),
    supabase
      .from('marketing_recommendations')
      .select(REC_COLUMNS)
      .eq('product_id', productId)
      .neq('status', 'dismissed')
      .order('created_at', {ascending: false}),
    supabase.from('marketing_strategies').select('strategy,updated_at').eq('product_id', productId).maybeSingle(),
  ]);
  return NextResponse.json({
    product,
    messages: messages.data ?? [],
    recommendations: recs.data ?? [],
    strategy: strategy.data?.strategy ?? null,
    strategyAt: strategy.data?.updated_at ?? null,
  });
}

// Clears the chat history for this product.
export async function DELETE(_req: Request, {params}: {params: Promise<{productId: string}>}) {
  const {productId} = await params;
  if (!uuidLike.test(productId)) return NextResponse.json({error: 'Product not found.'}, {status: 404});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  await supabase.from('assistant_messages').delete().eq('product_id', productId);
  return NextResponse.json({ok: true});
}
