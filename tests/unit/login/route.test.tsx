import { vi } from 'vitest';
import LoginPage from '../../../app/login/page';
import { describeRoute } from '../helpers/describe-route';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

describeRoute('/login', {
  Page: LoginPage,
  heading: 'Sign in to your account',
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
