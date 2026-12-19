// 9b billing checkout route.ts
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {createClient} from '@/lib/supabase/server';
import {PACKS, PLANS} from '@/lib/pricing';
import {paystack, planCodeFor} from '@/lib/paystack';

const Input = z.object({sku: z.string().max(40)});

export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({error: 'Please choose a plan or a pack.'}, {status: 400});

  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user || !user.email) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  // The price always comes from our own list, never from the browser.
  const plan = PLANS.find((p) => p.id === parsed.data.sku);
  const pack = PACKS.find((p) => p.id === parsed.data.sku);
  const item = plan ?? pack;
  if (!item) return NextResponse.json({error: 'That item does not exist.'}, {status: 400});

  let planCode: string | undefined;
  if (plan) {
    planCode = planCodeFor(plan.id);
    if (!planCode) {
      return NextResponse.json({error: 'Monthly plans are not available yet. Credit packs are.'}, {status: 503});
    }
    const {data: sub} = await supabase
      .from('subscriptions')
      .select('status,current_period_end')
      .eq('owner_id', user.id)
      .maybeSingle();
    const stillRunning =
      sub && (sub.status === 'active' || sub.status === 'past_due' || sub.status === 'cancelling') &&
      (!sub.current_period_end || new Date(sub.current_period_end as string) > new Date());
    if (stillRunning) {
      return NextResponse.json(
        {error: 'You already have a monthly plan. Use "Manage plan" to change or cancel it first.'},
        {status: 409},
      );
    }
  }

  try {
    const origin = new URL(req.url).origin;
    const data = await paystack<{authorization_url: string; reference: string}>('/transaction/initialize', {
      method: 'POST',
      body: {
        email: user.email,
        amount: String(item.priceUsd * 100),
        currency: 'USD',
        reference: `imv_${randomUUID().replace(/-/g, '')}`,
        callback_url: `${origin}/billing`,
        metadata: {userId: user.id, sku: item.id, kind: plan ? 'plan' : 'pack'},
        ...(planCode ? {plan: planCode} : {}),
      },
    });
    return NextResponse.json({url: data.authorization_url});
  } catch (e) {
    console.error(e);
    return NextResponse.json({error: 'Could not start the payment. Please try again.'}, {status: 500});
  }
}
