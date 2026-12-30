import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import LoginPage from '../../../app/login/page';
import { appName } from '../../../constants/app';
import { auth, resetAuth } from '../helpers/auth-mock';
import { conflict, deferred, member, superAdmin } from '../helpers/fixtures';
import { router } from '../helpers/navigation-mock';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));
beforeEach(() => resetAuth(null));

async function signIn() {
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@b.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
  await act(async () => { fireEvent.click(screen.getByRole('button')); });
}

test('shows the application name from the constants', () => {
  render(<LoginPage />);
  expect(screen.getByText(appName)).toBeInTheDocument();
});

test('sends the credentials', async () => {
  auth.login.mockResolvedValue(member);
  render(<LoginPage />);
  await signIn();
  expect(auth.login).toHaveBeenCalledWith('a@b.test', 'secret');
});

test.each([[member, '/'], [superAdmin, '/super-admin']])('sends a signed-in user home (%#)', (user, home) => {
  resetAuth(user);
  render(<LoginPage />);
  expect(router.replace).toHaveBeenCalledWith(home);
});

test('does not redirect while the session is loading', () => {
  resetAuth(member);
  auth.isLoading = true;
  render(<LoginPage />);
  expect(router.replace).not.toHaveBeenCalled();
});

test.each([
  ['conflict: a 409 shows the message of the server', conflict('Try again.'), 'Try again.'],
  ['an unknown error has a fallback', new Error('x'), 'Unable to sign in. Please try again.'],
])('%s and the form can be used again', async (_label, cause, text) => {
  auth.login.mockRejectedValueOnce(cause).mockResolvedValueOnce(member);
  render(<LoginPage />);
  await signIn();
  expect(screen.getByText(text)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  await signIn();
  expect(screen.queryByText(text)).toBeNull();
});

test('conflict: the form cannot be sent twice', async () => {
  const pending = deferred<typeof member>();
  auth.login.mockReturnValue(pending.promise);
  render(<LoginPage />);
  await signIn();
  expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled();
  await signIn();
  expect(auth.login).toHaveBeenCalledTimes(1);
  await act(async () => { pending.resolve(member); });
});
