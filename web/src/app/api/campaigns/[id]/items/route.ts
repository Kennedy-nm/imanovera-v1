// 22a campaign items route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {uuidLike} from '@/lib/products';
import {ItemInput} from '@/lib/campaigns';

export async function POST(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const parsed = ItemInput.safeParse(await req.json().catch(() => null));
  if (!uuidLike.test(id) || !parsed.success) return NextResponse.json({error: 'Please check the details.'}, {status: 400});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  const {data: camp} = await supabase.from('campaigns').select('id').eq('id', id).maybeSingle();
  if (!camp) return NextResponse.json({error: 'Campaign not found.'}, {status: 404});
  const {count} = await supabase.from('campaign_items').select('id', {count: 'exact', head: true}).eq('campaign_id', id);
  if ((count ?? 0) >= 300) return NextResponse.json({error: 'This campaign has the most items it can hold.'}, {status: 400});
  const d = parsed.data;
  const {error} = await supabase.from('campaign_items').insert({
    owner_id: auth.user.id,
    campaign_id: id,
    kind: d.kind,
    title: d.title,
    notes: d.notes ?? '',
    platform: d.platform ?? '',
    planned_date: d.plannedDate,
  });
  if (error) return NextResponse.json({error: 'Could not add the item.'}, {status: 500});
  return NextResponse.json({ok: true});
}
