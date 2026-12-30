// 14a products route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {ProductCreate, toColumns} from '@/lib/products';

const MAX_PRODUCTS = 30;

export async function GET() {
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  const {data, error} = await supabase
    .from('products')
    .select('id,name,category,description,analysis_at,updated_at')
    .order('updated_at', {ascending: false});
  if (error) return NextResponse.json({error: 'Could not load your products.'}, {status: 500});
  return NextResponse.json({products: data});
}

export async function POST(req: Request) {
  const parsed = ProductCreate.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: parsed.error.issues[0]?.message || 'Please check the product details.'}, {status: 400});
  }
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {count} = await supabase.from('products').select('id', {count: 'exact', head: true});
  if ((count ?? 0) >= MAX_PRODUCTS) {
    return NextResponse.json({error: `You can keep up to ${MAX_PRODUCTS} products. Delete one to add another.`}, {status: 400});
  }

  const {data, error} = await supabase
    .from('products')
    .insert({owner_id: user.id, ...toColumns(parsed.data)})
    .select('id')
    .single();
  if (error || !data) {
    console.error('create product failed', error?.message);
    return NextResponse.json({error: 'Could not save the product.'}, {status: 500});
  }
  return NextResponse.json({id: data.id});
}
