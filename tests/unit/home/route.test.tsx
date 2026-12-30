import { vi } from 'vitest';
import HomePage from '../../../app/page';
import { describeRoute } from '../helpers/describe-route';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

describeRoute('/', {
  Page: HomePage,
  heading: 'Welcome, Mia Member',
  api: [],
  outcomes: {
    'a visitor': '/login',
    'a user with every module': 'shown',
    'a user with only Chat': 'shown',
    'a user with only File Manager': 'shown',
    'a user without modules': 'shown',
    'the Super Admin': '/super-admin',
  },
});
