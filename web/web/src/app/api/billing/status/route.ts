// 9b billing status route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {creditBalance} from '@/lib/credits';
import {PLANS} from '@/lib/pricing';
import {planCodeFor} from '@/lib/paystack';

export async function GET() {
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  try {
    const {data: sub} = await supabase
      .from('subscriptions')
      .select('plan_id,status,current_period_end,subscription_code')
      .eq('owner_id', auth.user.id)
      .maybeSingle();
    return NextResponse.json({
      balance: await creditBalance(auth.user.id),
      subscription: sub
        ? {
            planId: sub.plan_id,
            status: sub.status,
            periodEnd: sub.current_period_end,
            canManage: Boolean(sub.subscription_code),
          }
        : null,
      plansAvailable: PLANS.every((p) => Boolean(planCodeFor(p.id))),
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({error: 'Could not load your billing details.'}, {status: 500});
  }
}
