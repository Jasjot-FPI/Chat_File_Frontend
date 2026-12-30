import { apiRoutes } from '../../constants/api-routes';
import { homeByRole } from '../../constants/app';
import { errorMessage } from '../../services/api-error';
import { publicApi } from '../../services/http';
import type { AppUser } from '../../types/auth';

/** Where a user belongs after signing in, or after opening a page of another role. */
export const homePath = (user: AppUser) => homeByRole[user.role];

export const signInErrorMessage = (cause: unknown): string => errorMessage(cause, 'Unable to sign in. Please try again.');

/** Returns the OTP, because the API only runs in demo mode until an SMS provider is connected. */
export async function requestOtp(phone: string): Promise<string> {
  return (await publicApi.post<{ otp: string }>(apiRoutes.auth.forgotPassword, { phone })).data.otp;
}

/** Returns a token that allows choosing a new password. */
export async function verifyOtp(phone: string, otp: string): Promise<string> {
  return (await publicApi.post<{ token: string }>(apiRoutes.auth.verifyOtp, { phone, otp })).data.token;
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await publicApi.post(apiRoutes.auth.resetPassword, { token, password });
}
