import { vi } from 'vitest';
import OverviewPage from '../../../app/super-admin/page';
import { describeRoute } from '../helpers/describe-route';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

describeRoute('/super-admin', {
  Page: OverviewPage,
  heading: 'Overview',
  api: ['/api/super-admin/overview'],
  outcomes: {
    'a visitor': '/login',
    'a user with every module': '/',
    'a user with only Chat': '/',
    'a user with only File Manager': '/',
    'a user without modules': '/',
    'the Super Admin': 'shown',
  },
});
