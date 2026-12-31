// 22a campaigns id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {uuidLike} from '@/lib/products';
import {CAMPAIGN_COLUMNS, CampaignPatch, ITEM_COLUMNS} from '@/lib/campaigns';

type Ctx = {params: Promise<{id: string}>};

async function who(id: string) {
  if (!uuidLike.test(id)) return {error: NextResponse.json({error: 'Campaign not found.'}, {status: 404})};
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return {error: NextResponse.json({error: 'Please sign in.'}, {status: 401})};
  return {supabase};
}

export async function GET(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {data: campaign} = await w.supabase.from('campaigns').select(CAMPAIGN_COLUMNS).eq('id', id).maybeSingle();
  if (!campaign) return NextResponse.json({error: 'Campaign not found.'}, {status: 404});
  const {data: items} = await w.supabase.from('campaign_items').select(ITEM_COLUMNS).eq('campaign_id', id).order('planned_date', {ascending: true}).limit(300);
  return NextResponse.json({campaign, items: items ?? []});
}

export async function PATCH(req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const parsed = CampaignPatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check your changes.'}, {status: 400});
  const d = parsed.data;
  const update: Record<string, unknown> = {updated_at: new Date().toISOString()};
  if (d.name !== undefined) update.name = d.name;
  if (d.goal !== undefined) update.goal = d.goal;
  if (d.status !== undefined) update.status = d.status;
  const {error} = await w.supabase.from('campaigns').update(update).eq('id', id);
  if (error) return NextResponse.json({error: 'Could not save your changes.'}, {status: 500});
  return NextResponse.json({ok: true});
}

export async function DELETE(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {error} = await w.supabase.from('campaigns').delete().eq('id', id);
  if (error) return NextResponse.json({error: 'Could not delete the campaign.'}, {status: 500});
  return NextResponse.json({ok: true});
}
