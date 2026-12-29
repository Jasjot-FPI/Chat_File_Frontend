'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { homeByRole } from '../../components/AppShell';
import { errorMessage } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

export default function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && user) router.replace(homeByRole[user.role]);
  }, [isLoading, router, user]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      // The effect above redirects once the signed-in user is known.
      await login(email, password);
    } catch (cause) {
      setError(errorMessage(cause, 'Unable to sign in. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f7fb] px-5 py-12 text-slate-900">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="mb-8 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-indigo-600 text-xl font-semibold text-white">C</div>
          <span className="text-sm font-semibold tracking-wide text-slate-700">CHAT &amp; FILES</span>
        </div>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-indigo-600">Welcome back</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Sign in to your account</h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">Use the email and password your administrator gave you.</p>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          <label className="block text-sm font-medium text-slate-700">
            Email address
            <input autoComplete="username" className="mt-2 w-full rounded-xl border border-slate-300 px-3.5 py-3 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Password
            <input autoComplete="current-password" className="mt-2 w-full rounded-xl border border-slate-300 px-3.5 py-3 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
          </label>
          {error && <p aria-live="polite" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
          <button className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={submitting} type="submit">
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}
