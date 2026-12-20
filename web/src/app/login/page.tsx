// 11b login page.tsx
'use client';
import Link from 'next/link';
import {useEffect, useState, type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase/client';

type Mode = 'in' | 'up' | 'forgot';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  // Messages after someone follows a link in one of our emails.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('confirmed')) setNotice('Your email is confirmed. Please sign in.');
    if (q.get('reset-failed')) setMessage('That reset link did not work. It may have expired. Please ask for a new one.');
  }, []);

  function switchTo(m: Mode) {
    setMode(m);
    setMessage('');
    setNotice('');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setNotice('');
    const supabase = createClient();
    const origin = window.location.origin;
    if (mode === 'in') {
      const {error} = await supabase.auth.signInWithPassword({email, password});
      if (error) setMessage(error.message);
      else {
        router.push('/');
        router.refresh();
      }
    } else if (mode === 'up') {
      const {data, error} = await supabase.auth.signUp({
        email,
        password,
        options: {emailRedirectTo: `${origin}/auth/callback`},
      });
      if (error) setMessage(error.message);
      else if (data.session) {
        router.push('/');
        router.refresh();
      } else setNotice('Check your email to confirm your account, then sign in.');
    } else {
      const {error} = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      });
      if (error) setMessage(error.message);
      else setNotice('If that email has an account, we have sent a link to choose a new password.');
    }
    setBusy(false);
  }

  const subtitle = mode === 'in' ? 'Sign in to continue' : mode === 'up' ? 'Create your account' : 'Reset your password';
  const button = mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link';

  return (
    <main className="mx-auto max-w-sm p-6">
      <h1 className="text-3xl font-bold">Imanovera</h1>
      <p className="mt-1 text-gray-600">{subtitle}</p>
      <form onSubmit={submit} className="mt-6 space-y-3">
        <input
          className="w-full rounded border p-3"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        {mode !== 'forgot' && (
          <input
            className="w-full rounded border p-3"
            type="password"
            placeholder="Password (at least 8 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
        )}
        <button className="w-full rounded bg-blue-600 p-3 font-semibold text-white disabled:opacity-50" disabled={busy}>
          {busy ? 'Please wait…' : button}
        </button>
      </form>
      {mode === 'up' && (
        <p className="mt-3 text-sm text-gray-600">
          By creating an account you agree to our{' '}
          <Link href="/terms" className="underline">Terms</Link> and{' '}
          <Link href="/privacy" className="underline">Privacy Policy</Link>.
        </p>
      )}
      {notice && <p className="mt-3 text-green-700">{notice}</p>}
      {message && <p className="mt-3 text-red-600">{message}</p>}
      <div className="mt-4 space-y-2">
        {mode === 'in' && (
          <button className="block text-gray-700 underline" onClick={() => switchTo('forgot')}>
            Forgot your password?
          </button>
        )}
        {mode === 'in' ? (
          <button className="block text-blue-700 underline" onClick={() => switchTo('up')}>
            New here? Create an account
          </button>
        ) : (
          <button className="block text-blue-700 underline" onClick={() => switchTo('in')}>
            Already have an account? Sign in
          </button>
        )}
      </div>
    </main>
  );
}
