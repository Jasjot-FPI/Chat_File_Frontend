'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { pageRoutes } from '../../constants/app';
import { useAuth } from '../../contexts/AuthContext';
import { AuthCard, AuthField, AuthMessage, AuthSubmit, authLinkClass } from './AuthCard';
import { signInErrorMessage } from './functions';
import { useRedirectSignedIn } from './useRedirectSignedIn';

export function LoginForm() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  useRedirectSignedIn(); // Also after signing in here.

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(email, password);
    } catch (cause) {
      setError(signInErrorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard description="Use the email and password your administrator gave you." eyebrow="Welcome back" title="Sign in to your account">
      <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
        <AuthField autoComplete="username" label="Email address" onChange={setEmail} type="email" value={email} />
        <AuthField autoComplete="current-password" label="Password" onChange={setPassword} type="password" value={password} />
        <p className="text-right"><Link className={authLinkClass} href={pageRoutes.forgotPassword}>Forgot password?</Link></p>
        {error && <AuthMessage tone="error">{error}</AuthMessage>}
        <AuthSubmit busy={submitting} busyLabel="Signing in…">Sign in</AuthSubmit>
      </form>
    </AuthCard>
  );
}
