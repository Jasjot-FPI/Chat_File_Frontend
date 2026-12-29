import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import OverviewPage from '../../../app/super-admin/page';
import { answer, auth, resetAuth } from '../helpers/auth-mock';
import { conflict, member, superAdmin } from '../helpers/fixtures';
import { router } from '../helpers/navigation-mock';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

let routes: Parameters<typeof answer>[0];
beforeEach(() => { resetAuth(superAdmin); routes = {}; answer(routes); });

describe('overview', () => {
  const path = 'GET /api/super-admin/overview';
  test('shows the totals', async () => {
    routes[path] = () => ({ overview: { totalUsers: 10, activeUsers: 7, inactiveUsers: 3, chatEnabledUsers: 6, fileManagerEnabledUsers: 5 } });
    render(<OverviewPage />);
    await screen.findByText('10');
    const cards = [...screen.getByRole('region', { name: 'User totals' }).children].map((card) => card.textContent);
    expect(cards).toEqual(['10Registered users', '7Active', '3Inactive', '6Chat enabled', '5File Manager enabled']);
  });
  test.each([['conflict: a 409', conflict('Not initialized.'), 'Not initialized.'], ['an unknown error', new Error('x'), 'Could not load the overview.']])(
    '%s is shown', async (_label, cause, text) => {
      routes[path] = () => { throw cause; };
      render(<OverviewPage />);
      expect(await screen.findByRole('alert')).toHaveTextContent(text);
    },
  );
  test('conflict: a normal user is redirected and nothing is requested', () => {
    resetAuth(member);
    render(<OverviewPage />);
    expect(router.replace).toHaveBeenCalledWith('/');
    expect(auth.request).not.toHaveBeenCalled();
  });
});
