// 14a products id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {PRODUCT_COLUMNS, ProductUpdate, toColumns, uuidLike} from '@/lib/products';

type Ctx = {params: Promise<{id: string}>};

async function who(id: string) {
  if (!uuidLike.test(id)) return {error: NextResponse.json({error: 'Product not found.'}, {status: 404})};
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return {error: NextResponse.json({error: 'Please sign in.'}, {status: 401})};
  return {supabase, user: auth.user};
}

export async function GET(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {supabase} = w;

  const {data: product} = await supabase.from('products').select(PRODUCT_COLUMNS).eq('id', id).maybeSingle();
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  const {data: assets} = await supabase
    .from('product_assets')
    .select('id,kind,path,file_name,created_at')
    .eq('product_id', id)
    .order('created_at', {ascending: true});
  const rows = assets ?? [];
  let urls: Record<string, string> = {};
  if (rows.length > 0) {
    const admin = createAdminClient();
    const {data: signed} = await admin.storage.from('assets').createSignedUrls(
      rows.map((a) => a.path),
      3600,
    );
    urls = Object.fromEntries((signed ?? []).filter((s) => s.path && s.signedUrl).map((s) => [s.path as string, s.signedUrl]));
  }
  return NextResponse.json({
    product,
    assets: rows.map((a) => ({id: a.id, kind: a.kind, fileName: a.file_name, url: urls[a.path] ?? ''})),
  });
}

export async function PATCH(req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {supabase, user} = w;

  const parsed = ProductUpdate.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({error: parsed.error.issues[0]?.message || 'Please check the product details.'}, {status: 400});
  }
  const columns = toColumns(parsed.data);
  if (Object.keys(columns).length === 0) return NextResponse.json({ok: true});

  const {data: before} = await supabase.from('products').select(PRODUCT_COLUMNS).eq('id', id).maybeSingle();
  if (!before) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  // Keep a copy of the old version (history). Only the server can write these.
  const {analysis: _analysis, ...snapshot} = before;
  void _analysis;
  const admin = createAdminClient();
  await admin.from('product_revisions').insert({product_id: id, owner_id: user.id, snapshot});

  const {error} = await supabase
    .from('products')
    .update({...columns, updated_at: new Date().toISOString()})
    .eq('id', id);
  if (error) {
    console.error('update product failed', error.message);
    return NextResponse.json({error: 'Could not save your changes.'}, {status: 500});
  }
  return NextResponse.json({ok: true});
}

export async function DELETE(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {supabase} = w;

  const {data: product} = await supabase.from('products').select('id').eq('id', id).maybeSingle();
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  const {data: assets} = await supabase.from('product_assets').select('path').eq('product_id', id);
  const paths = (assets ?? []).map((a) => a.path as string);
  if (paths.length > 0) {
    await createAdminClient().storage.from('assets').remove(paths);
  }
  const {error} = await supabase.from('products').delete().eq('id', id);
  if (error) return NextResponse.json({error: 'Could not delete the product.'}, {status: 500});
  return NextResponse.json({ok: true});
}
