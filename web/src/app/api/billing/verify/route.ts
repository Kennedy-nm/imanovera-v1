// 9b billing verify route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {applyCharge, paystack, type PaystackTx} from '@/lib/paystack';

// Called when Paystack sends the customer back to us. It asks Paystack directly whether the payment
// really happened, then gives the credits (once).
export async function GET(req: Request) {
  const reference = new URL(req.url).searchParams.get('reference') ?? '';
  if (!/^[A-Za-z0-9._=-]{6,100}$/.test(reference)) {
    return NextResponse.json({error: 'Invalid payment reference.'}, {status: 400});
  }
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  try {
    const tx = await paystack<PaystackTx>(`/transaction/verify/${encodeURIComponent(reference)}`);
    const meta = tx.metadata && typeof tx.metadata === 'object' ? tx.metadata : {};
    if (meta.userId !== auth.user.id) {
      return NextResponse.json({error: 'This payment belongs to another account.'}, {status: 403});
    }
    if (tx.status !== 'success') {
      return NextResponse.json({paid: false, status: tx.status ?? 'unknown'});
    }
    const result = await applyCharge(tx);
    if (!result.ok) {
      console.error('Payment could not be applied:', reference, result.reason);
      return NextResponse.json(
        {error: 'Your payment went through but we could not add the credits yet. Please contact support.'},
        {status: 500},
      );
    }
    return NextResponse.json({paid: true, kind: result.kind, credits: result.credits, already: result.already});
  } catch (e) {
    console.error(e);
    return NextResponse.json({error: 'Could not confirm the payment. Please refresh in a minute.'}, {status: 500});
  }
}
