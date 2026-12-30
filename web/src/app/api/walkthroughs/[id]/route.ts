// 18a walkthroughs id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {signPaths} from '@/lib/media';
import {uuidLike} from '@/lib/products';
import {WALK_COLUMNS, WalkthroughPatch, type WalkthroughRow} from '@/lib/walkthroughs';

type Ctx = {params: Promise<{id: string}>};

async function who(id: string) {
  if (!uuidLike.test(id)) return {error: NextResponse.json({error: 'Walkthrough not found.'}, {status: 404})};
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return {error: NextResponse.json({error: 'Please sign in.'}, {status: 401})};
  return {supabase, user: auth.user};
}

export async function GET(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {data} = await w.supabase.from('walkthroughs').select(WALK_COLUMNS).eq('id', id).maybeSingle();
  const row = data as WalkthroughRow | null;
  if (!row) return NextResponse.json({error: 'Walkthrough not found.'}, {status: 404});

  const paths = [...new Set(row.steps.map((s) => s.path))].filter((p) => p.startsWith(`${w.user.id}/`));
  const urls = await signPaths(createAdminClient(), paths, 3600);
  const {data: product} = await w.supabase.from('products').select('id,name').eq('id', row.product_id).maybeSingle();
  return NextResponse.json({
    walkthrough: row,
    product,
    urls: Object.fromEntries(urls),
  });
}

export async function PATCH(req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const parsed = WalkthroughPatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check your changes.'}, {status: 400});

  const {data} = await w.supabase.from('walkthroughs').select('id,steps').eq('id', id).maybeSingle();
  if (!data) return NextResponse.json({error: 'Walkthrough not found.'}, {status: 404});

  const update: Record<string, unknown> = {updated_at: new Date().toISOString()};
  if (parsed.data.title !== undefined) update.title = parsed.data.title;
  if (parsed.data.steps !== undefined) {
    // Steps may only point at pictures the person already uses here, so a path cannot be swapped for someone else's file.
    const allowed = new Set((data.steps as {path: string}[]).map((s) => s.path));
    if (parsed.data.steps.some((s) => !allowed.has(s.path))) {
      return NextResponse.json({error: 'One of the pictures is not part of this walkthrough.'}, {status: 400});
    }
    update.steps = parsed.data.steps;
  }
  const {error} = await w.supabase.from('walkthroughs').update(update).eq('id', id);
  if (error) return NextResponse.json({error: 'Could not save your changes.'}, {status: 500});
  return NextResponse.json({ok: true});
}

export async function DELETE(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {error} = await w.supabase.from('walkthroughs').delete().eq('id', id);
  if (error) return NextResponse.json({error: 'Could not delete the walkthrough.'}, {status: 500});
  return NextResponse.json({ok: true});
}
