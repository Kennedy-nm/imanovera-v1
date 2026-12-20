// 10e auth callback route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

// The link in the confirmation email lands here. We swap its code for a signed-in session.
export async function GET(request: Request) {
  const {searchParams, origin} = new URL(request.url);
  const code = searchParams.get('code');
  if (code) {
    const supabase = await createClient();
    const {error} = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/`);
  }
  // Opened on another device or the link expired: the email is still confirmed, so ask them to sign in.
  return NextResponse.redirect(`${origin}/login?confirmed=1`);
}
