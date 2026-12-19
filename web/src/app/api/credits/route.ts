// 9a credits route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {creditBalance} from '@/lib/credits';

export async function GET() {
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  try {
    return NextResponse.json({balance: await creditBalance(auth.user.id)});
  } catch (e) {
    console.error(e);
    return NextResponse.json({error: 'Could not load your credits.'}, {status: 500});
  }
}
