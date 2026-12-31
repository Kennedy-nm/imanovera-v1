// 22a AppNav.tsx
'use client';
import {useCallback, useEffect, useState} from 'react';
import {usePathname, useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase/client';

// Pages that belong to the signed-in app. The welcome, login, terms and privacy pages do not show the menu.
const APP_PATHS = ['/', '/products', '/assistant', '/scripts', '/walkthroughs', '/graphics', '/social', '/campaigns', '/studio', '/billing', '/characters', '/series'];

const ITEMS: {label: string; href?: string; match: (p: string) => boolean}[] = [
  {label: 'Dashboard', href: '/', match: (p) => p === '/'},
  {label: 'My Products', href: '/products', match: (p) => p.startsWith('/products')},
  {label: 'AI Marketing Assistant', href: '/assistant', match: (p) => p.startsWith('/assistant')},
  {label: 'Content Studio', href: '/studio', match: (p) => p.startsWith('/studio') || p.startsWith('/scripts') || p.startsWith('/walkthroughs') || p.startsWith('/graphics') || p.startsWith('/social') || p.startsWith('/characters') || p.startsWith('/series')},
  {label: 'Marketing Campaigns', href: '/campaigns', match: (p) => p.startsWith('/campaigns')},
  {label: 'My Marketing Assets', match: () => false},
  {label: 'Billing and Credits', href: '/billing', match: (p) => p.startsWith('/billing')},
];

export function AppNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [balance, setBalance] = useState<number | null>(null);
  const show = APP_PATHS.some((p) => (p === '/' ? pathname === '/' : pathname.startsWith(p)));

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/credits');
      if (res.ok) setBalance(((await res.json()) as {balance: number}).balance);
    } catch {
      /* the counter just stays as it was */
    }
  }, []);

  useEffect(() => {
    if (!show) return;
    void refresh();
    window.addEventListener('credits-changed', refresh);
    return () => window.removeEventListener('credits-changed', refresh);
  }, [show, refresh, pathname]);

  if (!show) return null;

  async function signOut() {
    await createClient().auth.signOut();
    router.push('/welcome');
    router.refresh();
  }

  return (
    <nav className="border-b border-gray-200 bg-white" aria-label="Main">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-1 gap-y-1 px-4 py-2">
        <a href="/" className="mr-3 text-lg font-bold">
          Imanovera
        </a>
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          if (!item.href) {
            return (
              <span key={item.label} className="cursor-default rounded px-2 py-1 text-sm text-gray-400" title="Coming soon">
                {item.label}
              </span>
            );
          }
          return (
            <a
              key={item.label}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`rounded px-2 py-1 text-sm ${active ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              {item.label}
            </a>
          );
        })}
        <span className="ml-auto flex items-center gap-3 text-sm">
          <a href="/billing" className="rounded border border-gray-300 px-2 py-1">
            {balance === null ? '…' : balance} credits
          </a>
          <button className="text-gray-600 underline" onClick={signOut}>
            Sign out
          </button>
        </span>
      </div>
    </nav>
  );
}
