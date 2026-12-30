import { vi } from 'vitest';
import FilesPage from '../../../app/files/page';
import { describeRoute } from '../helpers/describe-route';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

describeRoute('/files', {
  Page: FilesPage,
  heading: 'File Manager',
  api: ['/api/files/items'],
  outcomes: {
    'a visitor': '/login',
    'a user with every module': 'shown',
    'a user with only Chat': 'denied',
    'a user with only File Manager': 'shown',
    'a user without modules': 'denied',
    'the Super Admin': 'shown',
  },
});
