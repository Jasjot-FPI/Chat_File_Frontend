import { homeByRole } from '../../constants/app';
import { errorMessage } from '../../services/api-error';
import type { AppUser } from '../../types/auth';

/** Where a user belongs after signing in, or after opening a page of another role. */
export const homePath = (user: AppUser) => homeByRole[user.role];

export const signInErrorMessage = (cause: unknown): string => errorMessage(cause, 'Unable to sign in. Please try again.');
