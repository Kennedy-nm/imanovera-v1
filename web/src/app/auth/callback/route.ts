// 11b auth callback route.ts
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';

// Links in our emails (confirm email, reset password) land here. We swap the code for a signed-in session.
export async function GET(request: Request) {
  const {searchParams, origin} = new URL(request.url);
  const code = searchParams.get('code');
  // Only allow a path on our own site, never another address.
  const nextParam = searchParams.get('next') ?? '/';
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/';

  if (code) {
    const supabase = await createClient();
    const {error} = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  // Opened on another device, or the link expired.
  const why = next === '/reset-password' ? 'reset-failed' : 'confirmed';
  return NextResponse.redirect(`${origin}/login?${why}=1`);
}
