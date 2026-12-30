import { vi } from 'vitest';
import ChatPage from '../../../app/chat/page';
import { describeRoute } from '../helpers/describe-route';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

describeRoute('/chat', {
  Page: ChatPage,
  heading: 'Select a conversation',
  api: ['/api/chat/conversations'],
  outcomes: {
    'a visitor': '/login',
    'a user with every module': 'shown',
    'a user with only Chat': 'shown',
    'a user with only File Manager': 'denied',
    'a user without modules': 'denied',
    'the Super Admin': 'shown',
  },
});
