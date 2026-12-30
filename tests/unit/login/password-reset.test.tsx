import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import ForgotPasswordPage from '../../../app/forgot-password/page';
import LoginPage from '../../../app/login/page';
import { resetAuth } from '../helpers/auth-mock';
import { failure, http, ok } from '../helpers/http-mock';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

const request = 'POST /api/auth/forgot-password';
const verify = 'POST /api/auth/verify-otp';
const reset = 'POST /api/auth/reset-password';
const sent = () => JSON.parse(String(http.send.mock.calls.at(-1)![0].data));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const title = (name: string) => expect(screen.getByRole('heading', { name })).toBeInTheDocument();

beforeEach(() => {
  resetAuth(null);
  http.send.mockClear();
  http.routes = {
    [request]: () => ok({ otp: '123456' }),
    [verify]: () => ok({ token: 'reset-token' }),
    [reset]: () => ({ status: 204 }),
  };
});

async function toOtp() {
  render(<ForgotPasswordPage />);
  fill('Mobile number', '9876543210');
  await click('Send OTP');
}
async function toPassword() {
  await toOtp();
  fill('OTP', '123456');
  await click('Verify OTP');
}
async function choose(password: string, confirmation = password) {
  fill('New password', password);
  fill('Confirm new password', confirmation);
  await click('Change password');
}

test('the login page links to the reset page', () => {
  render(<LoginPage />);
  expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password');
});

describe('forgot password', () => {
  test('goes from the mobile number to the OTP to the new password', async () => {
    await toOtp();
    expect(sent()).toEqual({ phone: '9876543210' });
    title('Enter the OTP');
    expect(screen.getByText('123456')).toBeInTheDocument();

    fill('OTP', '123456');
    await click('Verify OTP');
    expect(sent()).toEqual({ phone: '9876543210', otp: '123456' });
    title('Choose a new password');

    await choose('12345');
    expect(sent()).toEqual({ token: 'reset-token', password: '12345' });
    title('Password changed');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  test('an unknown number stays on the first step', async () => {
    http.routes[request] = () => failure(404, 'USER_NOT_FOUND', 'No active user account has this mobile number.');
    await toOtp();
    expect(screen.getByText('No active user account has this mobile number.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send OTP' })).toBeEnabled();
  });

  test('a wrong OTP does not open the password step, and a new one can be requested', async () => {
    http.routes[verify] = () => failure(400, 'INVALID_OTP', 'This OTP is incorrect.');
    await toPassword();
    expect(screen.getByText('This OTP is incorrect.')).toBeInTheDocument();
    expect(screen.queryByLabelText('New password')).toBeNull();

    http.routes[request] = () => ok({ otp: '654321' });
    await click('Send a new OTP');
    expect(screen.getByText('654321')).toBeInTheDocument();
    expect(screen.getByLabelText('OTP')).toHaveValue('');
    expect(screen.queryByText('This OTP is incorrect.')).toBeNull();
  });

  test('sends nothing when the passwords differ', async () => {
    await toPassword();
    await choose('12345', '12346');
    expect(screen.getByText('The passwords do not match.')).toBeInTheDocument();
    expect(http.count(reset)).toBe(0);
  });

  test('conflict: when the step has expired the user can start again', async () => {
    http.routes[reset] = () => failure(400, 'INVALID_RESET_TOKEN', 'This took too long.');
    await toPassword();
    await choose('12345');
    expect(screen.getByText('This took too long.')).toBeInTheDocument();
    await click('Start again');
    title('Forgot your password?');
  });
});
