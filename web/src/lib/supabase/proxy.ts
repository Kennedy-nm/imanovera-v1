// 11b proxy.ts
import {createServerClient} from '@supabase/ssr';
import {NextResponse, type NextRequest} from 'next/server';

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({request});

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({name, value}) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({request});
          cookiesToSet.forEach(({name, value, options}) => supabaseResponse.cookies.set(name, value, options));
        },
      },
    },
  );

  // Do not add code between createServerClient and getClaims().
  const {data} = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;

  if (!signedIn && path.startsWith('/api')) {
    return NextResponse.json({error: 'Please sign in.'}, {status: 401});
  }
  const isPublic = ['/login', '/welcome', '/auth/', '/terms', '/privacy'].some((p) => path.startsWith(p));
  if (!signedIn && !isPublic) {
    const url = request.nextUrl.clone();
    // 10b: first-time visitors see the welcome page; other pages ask them to sign in.
    url.pathname = path === '/' ? '/welcome' : '/login';
    return NextResponse.redirect(url);
  }
  return supabaseResponse;
}