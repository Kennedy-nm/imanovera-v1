// 11a LegalPage.tsx
import Link from 'next/link';
import type {ReactNode} from 'react';
import {SITE} from '@/lib/site';

export function LegalPage({title, children}: {title: string; children: ReactNode}) {
  return (
    <main className="flex-1 bg-white text-zinc-900">
      <div className="mx-auto max-w-3xl px-6 py-10">
        <Link href="/welcome" className="text-sm font-semibold text-zinc-700 hover:underline">
          ← {SITE.name}
        </Link>
        <h1 className="mt-6 text-3xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-zinc-500">Last updated: {SITE.lastUpdated}</p>
        <div className="mt-8 space-y-8 text-[15px] leading-relaxed text-zinc-700">{children}</div>
        <div className="mt-12 flex gap-5 border-t border-zinc-200 pt-6 text-sm text-zinc-500">
          <Link href="/terms" className="hover:underline">Terms</Link>
          <Link href="/privacy" className="hover:underline">Privacy</Link>
          <Link href="/login" className="hover:underline">Sign in</Link>
        </div>
      </div>
    </main>
  );
}

export function Section({title, children}: {title: string; children: ReactNode}) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold text-zinc-900">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}
