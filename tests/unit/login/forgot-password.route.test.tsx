import { vi } from 'vitest';
import ForgotPasswordPage from '../../../app/forgot-password/page';
import { describeRoute } from '../helpers/describe-route';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

describeRoute('/forgot-password', {
  Page: ForgotPasswordPage,
  heading: 'Forgot your password?',
  api: [],
  outcomes: {
    'a visitor': 'shown',
    'a user with every module': '/',
    'a user with only Chat': '/',
    'a user with only File Manager': '/',
    'a user without modules': '/',
    'the Super Admin': '/super-admin',
  },
});
