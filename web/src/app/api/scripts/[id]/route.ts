// 16a scripts id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {uuidLike} from '@/lib/products';
import {SCRIPT_COLUMNS, ScriptPatch, type ScriptRow} from '@/lib/scripts';

type Ctx = {params: Promise<{id: string}>};

async function who(id: string) {
  if (!uuidLike.test(id)) return {error: NextResponse.json({error: 'Script not found.'}, {status: 404})};
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return {error: NextResponse.json({error: 'Please sign in.'}, {status: 401})};
  return {supabase};
}

export async function GET(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {data} = await w.supabase.from('scripts').select(SCRIPT_COLUMNS).eq('id', id).maybeSingle();
  if (!data) return NextResponse.json({error: 'Script not found.'}, {status: 404});
  const {data: product} = await w.supabase.from('products').select('id,name').eq('id', (data as ScriptRow).product_id).maybeSingle();
  return NextResponse.json({script: data, product});
}

export async function PATCH(req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const parsed = ScriptPatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check your changes.'}, {status: 400});
  const p = parsed.data;

  const {data: found} = await w.supabase.from('scripts').select(SCRIPT_COLUMNS).eq('id', id).maybeSingle();
  const cur = found as ScriptRow | null;
  if (!cur) return NextResponse.json({error: 'Script not found.'}, {status: 404});

  const update: Record<string, unknown> = {updated_at: new Date().toISOString()};
  const textChanged = p.title !== undefined || p.sections !== undefined;
  if (p.title !== undefined) update.title = p.title;
  if (p.sections !== undefined) update.sections = p.sections;
  if (p.storyboard !== undefined) update.storyboard = p.storyboard;

  // Editing approved work sends it back to draft, so an approval never covers text that was changed afterwards.
  if (textChanged && cur.script_status === 'approved') update.script_status = 'draft';
  if ((textChanged || p.storyboard !== undefined) && cur.storyboard) update.storyboard_status = 'draft';
  if (p.storyboard !== undefined && !cur.storyboard) update.storyboard_status = 'draft';

  if (p.approveScript !== undefined) {
    const sections = p.sections ?? cur.sections;
    if (p.approveScript && !sections.some((s) => s.text.trim())) {
      return NextResponse.json({error: 'The script is empty.'}, {status: 400});
    }
    update.script_status = p.approveScript ? 'approved' : 'draft';
    if (!p.approveScript && cur.storyboard) update.storyboard_status = 'draft';
  }
  if (p.approveStoryboard !== undefined) {
    const scriptOk = (update.script_status ?? cur.script_status) === 'approved';
    const board = p.storyboard ?? cur.storyboard;
    if (p.approveStoryboard && (!board || !scriptOk)) {
      return NextResponse.json({error: 'Approve the script and make a storyboard first.'}, {status: 400});
    }
    update.storyboard_status = p.approveStoryboard ? 'approved' : board ? 'draft' : 'none';
  }

  const {error} = await w.supabase.from('scripts').update(update).eq('id', id);
  if (error) return NextResponse.json({error: 'Could not save your changes.'}, {status: 500});
  return NextResponse.json({ok: true});
}

export async function DELETE(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {error} = await w.supabase.from('scripts').delete().eq('id', id);
  if (error) return NextResponse.json({error: 'Could not delete the script.'}, {status: 500});
  return NextResponse.json({ok: true});
}
