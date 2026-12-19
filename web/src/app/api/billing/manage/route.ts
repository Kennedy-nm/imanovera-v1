// 9b billing manage route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {paystack} from '@/lib/paystack';

// A link to Paystack's page where the customer can update their card or cancel the plan.
export async function GET() {
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: sub} = await supabase.from('subscriptions').select('subscription_code').eq('owner_id', auth.user.id).maybeSingle();
  if (!sub?.subscription_code) {
    return NextResponse.json(
      {error: 'Your plan is still being set up. Please try again in a few minutes.'},
      {status: 404},
    );
  }
  try {
    const data = await paystack<{link: string}>(`/subscription/${encodeURIComponent(sub.subscription_code as string)}/manage/link`);
    return NextResponse.json({url: data.link});
  } catch (e) {
    console.error(e);
    return NextResponse.json({error: 'Could not open the plan page right now.'}, {status: 500});
  }
}
