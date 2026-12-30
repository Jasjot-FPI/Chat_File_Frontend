import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import ChatPage from '../../../app/chat/page';
import { resetAuth } from '../helpers/auth-mock';
import { describeRoute } from '../helpers/describe-route';
import { superAdmin } from '../helpers/fixtures';
import { router } from '../helpers/navigation-mock';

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
    'the Super Admin': '/super-admin',
  },
});

test('conflict: the Super Admin is redirected even with the module enabled', () => {
  resetAuth({ ...superAdmin, chatEnabled: true });
  render(<ChatPage />);
  expect(screen.queryByText('Select a conversation')).toBeNull();
  expect(router.replace).toHaveBeenCalledWith('/super-admin');
});
