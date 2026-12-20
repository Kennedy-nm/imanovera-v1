// 11a welcome page.tsx
import Link from 'next/link';
import {PLANS, PACKS, TRIAL_CREDITS, CREDITS_PER_SHORT_VIDEO} from '@/lib/pricing';

const STARTERS = [
  {
    icon: '🏪',
    title: 'Business videos',
    text: 'Upload your product photos and get a short marketing video with a script, voice and music.',
  },
  {
    icon: '🎓',
    title: 'Teaching series',
    text: 'Turn a lesson into a video with the same friendly cartoon teacher in every episode.',
  },
  {
    icon: '📖',
    title: 'Story videos',
    text: 'Write a story and watch your characters speak it, each with their own voice.',
  },
];

const STEPS = [
  {n: '1', title: 'Tell us your idea', text: 'Type a topic, a lesson or a story. No editing skills needed.'},
  {n: '2', title: 'Review and adjust', text: 'See the scenes, pictures and voices. Change anything you like.'},
  {n: '3', title: 'Play your video', text: 'Preview it right in your browser, with music and captions.'},
];

export default function Welcome() {
  return (
    <main className="flex-1 bg-white text-zinc-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <span className="text-xl font-bold">Imanovera</span>
        <Link href="/login" className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50">
          Sign in
        </Link>
      </header>

      <section className="mx-auto max-w-3xl px-6 py-16 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Make videos with AI. No experience needed.</h1>
        <p className="mt-5 text-lg text-zinc-600">
          Business adverts, classroom lessons and children&apos;s stories, created from a few words and your own
          characters.
        </p>
        <Link
          href="/login"
          className="mt-8 inline-block rounded-xl bg-zinc-900 px-7 py-3 text-base font-semibold text-white hover:bg-zinc-700"
        >
          Start free
        </Link>
        <p className="mt-3 text-sm text-zinc-500">
          New accounts get {TRIAL_CREDITS} free credits, about one short video. No card needed.
        </p>
      </section>

      <section className="mx-auto grid max-w-5xl gap-5 px-6 pb-16 sm:grid-cols-3">
        {STARTERS.map((s) => (
          <div key={s.title} className="rounded-2xl border border-zinc-200 p-6">
            <div className="text-3xl">{s.icon}</div>
            <h2 className="mt-3 text-lg font-semibold">{s.title}</h2>
            <p className="mt-2 text-sm text-zinc-600">{s.text}</p>
          </div>
        ))}
      </section>

      <section className="bg-zinc-50 py-16">
        <div className="mx-auto max-w-5xl px-6">
          <h2 className="text-center text-2xl font-bold">How it works</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n}>
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 font-semibold text-white">
                  {s.n}
                </div>
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-zinc-600">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-16">
        <h2 className="text-center text-2xl font-bold">Simple pricing</h2>
        <p className="mt-2 text-center text-sm text-zinc-600">
          You spend credits only when you use AI. A short video is roughly {CREDITS_PER_SHORT_VIDEO} credits.
        </p>
        <div className="mt-8 grid gap-5 sm:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.id} className="rounded-2xl border border-zinc-200 p-6 text-center">
              <h3 className="font-semibold">{p.name}</h3>
              <p className="mt-2 text-3xl font-bold">
                ${p.priceUsd}
                <span className="text-base font-normal text-zinc-500"> / month</span>
              </p>
              <p className="mt-2 text-sm text-zinc-600">{p.credits} credits every month</p>
            </div>
          ))}
        </div>
        <p className="mt-5 text-center text-sm text-zinc-600">
          Need more? Extra packs start at ${PACKS[0].priceUsd} for {PACKS[0].credits} credits.
        </p>
      </section>

      <footer className="border-t border-zinc-200 py-8 text-center text-sm text-zinc-500">
        © Imanovera · Currently in private beta ·{' '}
        <Link href="/terms" className="underline">Terms</Link> ·{' '}
        <Link href="/privacy" className="underline">Privacy</Link>
      </footer>
    </main>
  );
}
