// 20a graphics id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {signPaths} from '@/lib/media';
import {uuidLike} from '@/lib/products';
import {GRAPHIC_COLUMNS, GraphicPatch, pathAllowed, specPaths, type GraphicRow} from '@/lib/graphics';

type Ctx = {params: Promise<{id: string}>};

async function who(id: string) {
  if (!uuidLike.test(id)) return {error: NextResponse.json({error: 'Graphic not found.'}, {status: 404})};
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return {error: NextResponse.json({error: 'Please sign in.'}, {status: 401})};
  return {supabase, user: auth.user};
}

export async function GET(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {data} = await w.supabase.from('graphics').select(GRAPHIC_COLUMNS).eq('id', id).maybeSingle();
  const row = data as GraphicRow | null;
  if (!row) return NextResponse.json({error: 'Graphic not found.'}, {status: 404});

  const paths = specPaths(row.spec).filter((p) => pathAllowed(p, w.user.id));
  const urls = await signPaths(createAdminClient(), paths, 3600);
  const {data: assets} = await w.supabase
    .from('product_assets')
    .select('id,kind,path,file_name')
    .eq('product_id', row.product_id)
    .order('created_at', {ascending: true});
  const own = (assets ?? []).filter((a) => pathAllowed(a.path as string, w.user.id));
  const more = await signPaths(createAdminClient(), own.map((a) => a.path as string), 3600);
  return NextResponse.json({
    graphic: row,
    urls: Object.fromEntries([...urls, ...more]),
    assets: own.map((a) => ({kind: a.kind, path: a.path, fileName: a.file_name})),
  });
}

export async function PATCH(req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const parsed = GraphicPatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check your changes.'}, {status: 400});

  const update: Record<string, unknown> = {updated_at: new Date().toISOString()};
  if (parsed.data.title !== undefined) update.title = parsed.data.title;
  if (parsed.data.spec !== undefined) {
    if (specPaths(parsed.data.spec).some((p) => !pathAllowed(p, w.user.id))) {
      return NextResponse.json({error: 'One of the pictures is not available.'}, {status: 400});
    }
    update.spec = parsed.data.spec;
  }
  const {error} = await w.supabase.from('graphics').update(update).eq('id', id);
  if (error) return NextResponse.json({error: 'Could not save your changes.'}, {status: 500});
  return NextResponse.json({ok: true});
}

export async function DELETE(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {error} = await w.supabase.from('graphics').delete().eq('id', id);
  if (error) return NextResponse.json({error: 'Could not delete the graphic.'}, {status: 500});
  return NextResponse.json({ok: true});
}
