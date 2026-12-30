'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { limits, pageRoutes } from '../../constants/app';
import { errorMessage } from '../../services/api-error';
import { AuthCard, AuthField, AuthMessage, AuthSubmit, authLinkClass } from './AuthCard';
import { requestOtp, resetPassword, verifyOtp } from './functions';
import { useRedirectSignedIn } from './useRedirectSignedIn';

const steps = {
  phone: { title: 'Forgot your password?', description: 'Enter the mobile number of your account to get an OTP.' },
  otp: { title: 'Enter the OTP', description: 'It has 6 digits and works for 5 minutes.' },
  password: { title: 'Choose a new password', description: `Use at least ${limits.passwordMinLength} characters.` },
  done: { title: 'Password changed', description: 'You can now sign in with your new password.' },
};

/** Mobile number, then OTP, then new password. */
export function ForgotPasswordForm() {
  const [step, setStep] = useState<keyof typeof steps>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useRedirectSignedIn();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause, 'Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  const sendOtp = () => run(async () => {
    setDemoOtp(await requestOtp(phone));
    setOtp('');
    setStep('otp');
  });

  function startAgain() {
    setError('');
    setPassword('');
    setConfirmation('');
    setStep('phone');
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 'phone') {
      void sendOtp();
    } else if (step === 'otp') {
      void run(async () => {
        setToken(await verifyOtp(phone, otp));
        setStep('password');
      });
    } else if (password !== confirmation) {
      setError('The passwords do not match.');
    } else {
      void run(async () => {
        await resetPassword(token, password);
        setStep('done');
      });
    }
  }

  const failure = error && <AuthMessage tone="error">{error}</AuthMessage>;

  return (
    <AuthCard {...steps[step]} eyebrow="Password help">
      {step !== 'done' && (
        <form className="mt-8 space-y-5" key={step} onSubmit={handleSubmit}>
          {step === 'phone' && (
            <>
              <AuthField autoComplete="tel" label="Mobile number" onChange={setPhone} placeholder="98765 43210" type="tel" value={phone} />
              {failure}
              <AuthSubmit busy={busy} busyLabel="Sending…">Send OTP</AuthSubmit>
            </>
          )}
          {step === 'otp' && (
            <>
              <AuthMessage tone="success">Demo mode: no SMS is sent. Your OTP is <strong>{demoOtp}</strong>.</AuthMessage>
              <AuthField autoComplete="one-time-code" inputMode="numeric" label="OTP" maxLength={6} onChange={setOtp} pattern="[0-9]{6}" title="6 digits" value={otp} />
              {failure}
              <AuthSubmit busy={busy} busyLabel="Verifying…">Verify OTP</AuthSubmit>
              <p className="flex justify-between">
                <button className={authLinkClass} disabled={busy} onClick={startAgain} type="button">Change number</button>
                <button className={authLinkClass} disabled={busy} onClick={sendOtp} type="button">Send a new OTP</button>
              </p>
            </>
          )}
          {step === 'password' && (
            <>
              <AuthField autoComplete="new-password" label="New password" minLength={limits.passwordMinLength} onChange={setPassword} type="password" value={password} />
              <AuthField autoComplete="new-password" label="Confirm new password" minLength={limits.passwordMinLength} onChange={setConfirmation} type="password" value={confirmation} />
              {failure}
              <AuthSubmit busy={busy} busyLabel="Saving…">Change password</AuthSubmit>
              <p className="text-center"><button className={authLinkClass} disabled={busy} onClick={startAgain} type="button">Start again</button></p>
            </>
          )}
        </form>
      )}
      <p className="mt-6 text-center"><Link className={authLinkClass} href={pageRoutes.login}>{step === 'done' ? 'Sign in' : 'Back to sign in'}</Link></p>
    </AuthCard>
  );
}
