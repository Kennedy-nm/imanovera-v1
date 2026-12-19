// 9b paystack webhook route.ts
import {NextResponse} from 'next/server';
import {createAdminClient} from '@/lib/supabase/admin';
import {applyCharge, planIdFromCode, validSignature, type PaystackTx} from '@/lib/paystack';

type SubData = {
  subscription_code?: string;
  customer?: {customer_code?: string} | null;
  plan?: {plan_code?: string} | null;
  next_payment_date?: string | null;
};

// Paystack calls this address by itself (no sign-in), so the signature check is what protects it.
export async function POST(req: Request) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get('x-paystack-signature'))) {
    return NextResponse.json({error: 'Invalid signature.'}, {status: 401});
  }

  let event: {event?: string; data?: unknown};
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({error: 'Invalid body.'}, {status: 400});
  }

  try {
    const admin = createAdminClient();
    const ownerOf = async (customerCode?: string) => {
      if (!customerCode) return null;
      const {data} = await admin.from('billing_customers').select('owner_id').eq('customer_code', customerCode).maybeSingle();
      return (data?.owner_id as string | undefined) ?? null;
    };

    switch (event.event) {
      case 'charge.success': {
        const result = await applyCharge(event.data as PaystackTx);
        // We may hear about a renewal before we know the customer: answer with an error so Paystack tries again later.
        if (!result.ok && result.reason === 'unknown_customer') {
          return NextResponse.json({error: 'Customer not known yet.'}, {status: 503});
        }
        if (!result.ok) console.error('charge.success not applied:', result.reason);
        break;
      }
      case 'subscription.create': {
        const d = event.data as SubData;
        const owner = await ownerOf(d.customer?.customer_code);
        if (!owner) return NextResponse.json({error: 'Customer not known yet.'}, {status: 503});
        const planId = d.plan?.plan_code ? planIdFromCode(d.plan.plan_code) : undefined;
        const fields = {
          subscription_code: d.subscription_code ?? null,
          status: 'active',
          updated_at: new Date().toISOString(),
          ...(d.next_payment_date ? {current_period_end: d.next_payment_date} : {}),
        };
        const {data: existing} = await admin.from('subscriptions').select('owner_id').eq('owner_id', owner).maybeSingle();
        if (existing) {
          await admin
            .from('subscriptions')
            .update({...fields, ...(planId ? {plan_id: planId} : {})})
            .eq('owner_id', owner);
        } else {
          await admin.from('subscriptions').insert({owner_id: owner, plan_id: planId ?? 'unknown', ...fields});
        }
        break;
      }
      case 'subscription.not_renew':
      case 'subscription.disable':
      case 'invoice.payment_failed': {
        const d = event.data as SubData & {subscription?: SubData};
        const customerCode = d.customer?.customer_code ?? d.subscription?.customer?.customer_code;
        const owner = await ownerOf(customerCode);
        if (!owner) break;
        const status =
          event.event === 'subscription.not_renew' ? 'cancelling' : event.event === 'subscription.disable' ? 'cancelled' : 'past_due';
        await admin
          .from('subscriptions')
          .update({status, updated_at: new Date().toISOString()})
          .eq('owner_id', owner);
        break;
      }
      default:
        break;
    }
  } catch (e) {
    console.error('Paystack webhook error:', e);
    return NextResponse.json({error: 'Could not process the event.'}, {status: 500});
  }
  return NextResponse.json({received: true});
}
