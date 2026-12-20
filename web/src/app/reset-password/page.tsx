// 11b reset-password page.tsx
'use client';
import {useState, type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage('');
    if (password !== again) {
      setMessage('The two passwords are not the same.');
      return;
    }
    setBusy(true);
    const supabase = createClient();
    const {error} = await supabase.auth.updateUser({password});
    if (error) {
      setMessage(error.message);
      setBusy(false);
      return;
    }
    router.push('/');
    router.refresh();
  }

  return (
    <main className="mx-auto max-w-sm p-6">
      <h1 className="text-3xl font-bold">Imanovera</h1>
      <p className="mt-1 text-gray-600">Choose a new password</p>
      <form onSubmit={submit} className="mt-6 space-y-3">
        <input
          className="w-full rounded border p-3"
          type="password"
          placeholder="New password (at least 8 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
        />
        <input
          className="w-full rounded border p-3"
          type="password"
          placeholder="Type it again"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          minLength={8}
          required
        />
        <button className="w-full rounded bg-blue-600 p-3 font-semibold text-white disabled:opacity-50" disabled={busy}>
          {busy ? 'Please wait…' : 'Save new password'}
        </button>
      </form>
      {message && <p className="mt-3 text-red-600">{message}</p>}
    </main>
  );
}
