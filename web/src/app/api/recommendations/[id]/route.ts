// 15a recommendations id route.ts
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {uuidLike} from '@/lib/products';

const Input = z.object({status: z.enum(['suggested', 'saved', 'dismissed'])});

export async function PATCH(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!uuidLike.test(id) || !parsed.success) return NextResponse.json({error: 'Not found.'}, {status: 404});
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  const {error} = await supabase.from('marketing_recommendations').update({status: parsed.data.status}).eq('id', id);
  if (error) return NextResponse.json({error: 'Could not save that.'}, {status: 500});
  return NextResponse.json({ok: true});
}
