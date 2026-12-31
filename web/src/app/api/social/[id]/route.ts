// 21a social id route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {uuidLike} from '@/lib/products';
import {cleanTag, SocialPatch} from '@/lib/social';

type Ctx = {params: Promise<{id: string}>};

async function who(id: string) {
  if (!uuidLike.test(id)) return {error: NextResponse.json({error: 'Post not found.'}, {status: 404})};
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return {error: NextResponse.json({error: 'Please sign in.'}, {status: 401})};
  return {supabase};
}

export async function PATCH(req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const parsed = SocialPatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please check your changes.'}, {status: 400});
  const d = parsed.data;

  const {data: row} = await w.supabase.from('social_posts').select('id,product_id,status').eq('id', id).maybeSingle();
  if (!row) return NextResponse.json({error: 'Post not found.'}, {status: 404});

  const update: Record<string, unknown> = {updated_at: new Date().toISOString()};
  if (d.title !== undefined) update.title = d.title;
  if (d.description !== undefined) update.description = d.description;
  if (d.hashtags !== undefined) update.hashtags = [...new Set(d.hashtags.map(cleanTag).filter(Boolean))];
  if (d.graphicId !== undefined) {
    if (d.graphicId) {
      const {data: g} = await w.supabase.from('graphics').select('id').eq('id', d.graphicId).eq('product_id', row.product_id).maybeSingle();
      if (!g) return NextResponse.json({error: 'Graphic not found.'}, {status: 404});
    }
    update.graphic_id = d.graphicId;
  }
  if (d.publishedUrl !== undefined) update.published_url = d.publishedUrl || null;
  if (d.status !== undefined) {
    update.status = d.status;
    update.published_at = d.status === 'published' ? new Date().toISOString() : null;
    if (d.status !== 'published' && d.publishedUrl === undefined) update.published_url = null;
  }
  const {error} = await w.supabase.from('social_posts').update(update).eq('id', id);
  if (error) return NextResponse.json({error: 'Could not save your changes.'}, {status: 500});
  return NextResponse.json({ok: true});
}

export async function DELETE(_req: Request, {params}: Ctx) {
  const {id} = await params;
  const w = await who(id);
  if (w.error) return w.error;
  const {error} = await w.supabase.from('social_posts').delete().eq('id', id);
  if (error) return NextResponse.json({error: 'Could not delete the post.'}, {status: 500});
  return NextResponse.json({ok: true});
}
