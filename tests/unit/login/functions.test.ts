import { expect, test } from 'vitest';
import { homePath, signInErrorMessage } from '../../../components/auth/functions';
import { conflict, member, superAdmin } from '../helpers/fixtures';

test('homePath depends on the role', () => {
  expect([homePath(member), homePath(superAdmin)]).toEqual(['/', '/super-admin']);
});

test('signInErrorMessage shows API messages and hides unexpected errors', () => {
  expect(signInErrorMessage(conflict('Try again.'))).toBe('Try again.');
  expect(signInErrorMessage(new Error('internal detail'))).toBe('Unable to sign in. Please try again.');
});
