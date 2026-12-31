// 22a campaign item route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {uuidLike} from '@/lib/products';
import {ItemPatch} from '@/lib/campaigns';

type Ctx = {params: Promise<{id: string; itemId: string}>};

async function who(id: string, itemId: string) {
  if (!uuidLike.test(id) || !uuidLike.test(itemId)) return {error: NextResponse.json({error: 'Item not found.'}, {status: 404})};
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return {error: NextResponse.json({error: 'Please sign in.'}, {status: 401})};
  return {supabase};
}

export async function PATCH(req: Request, {params}: Ctx) {
  const {id, itemId} = await params;
  const w = await who(id, itemId);
  if (w.error) return w.error;
  const parsed = ItemPatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check your changes.'}, {status: 400});
  const d = parsed.data;
  const update: Record<string, unknown> = {};
  if (d.kind !== undefined) update.kind = d.kind;
  if (d.title !== undefined) update.title = d.title;
  if (d.notes !== undefined) update.notes = d.notes;
  if (d.platform !== undefined) update.platform = d.platform;
  if (d.plannedDate !== undefined) update.planned_date = d.plannedDate;
  if (d.done !== undefined) update.done = d.done;
  if (Object.keys(update).length === 0) return NextResponse.json({ok: true});
  const {error} = await w.supabase.from('campaign_items').update(update).eq('id', itemId).eq('campaign_id', id);
  if (error) return NextResponse.json({error: 'Could not save your changes.'}, {status: 500});
  return NextResponse.json({ok: true});
}

export async function DELETE(_req: Request, {params}: Ctx) {
  const {id, itemId} = await params;
  const w = await who(id, itemId);
  if (w.error) return w.error;
  const {error} = await w.supabase.from('campaign_items').delete().eq('id', itemId).eq('campaign_id', id);
  if (error) return NextResponse.json({error: 'Could not delete the item.'}, {status: 500});
  return NextResponse.json({ok: true});
}
