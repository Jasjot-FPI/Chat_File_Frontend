import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { AppShell } from '../../../components/AppShell';
import { auth, resetAuth } from '../helpers/auth-mock';
import { conflict, member, superAdmin } from '../helpers/fixtures';
import { location, router } from '../helpers/navigation-mock';
import { notify } from '../helpers/toast-mock';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));
beforeEach(() => { resetAuth(); location.pathname = '/'; });

const links = () => screen.getAllByRole('link').map((link) => link.getAttribute('href'));

describe('access', () => {
  test('waits for the session before deciding', () => {
    resetAuth(null);
    auth.isLoading = true;
    render(<AppShell>Secret</AppShell>);
    expect(screen.queryByText('Secret')).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });

  test('sends visitors to the login page', () => {
    resetAuth(null);
    render(<AppShell>Secret</AppShell>);
    expect(screen.queryByText('Secret')).toBeNull();
    expect(router.replace).toHaveBeenCalledWith('/login');
  });

  test.each([
    ['a user on an admin page', member, 'SUPER_ADMIN', '/'],
    ['the Super Admin on a user page', superAdmin, 'USER', '/super-admin'],
  ] as const)('conflict: %s is sent to their own home', (_label, user, role, home) => {
    resetAuth(user);
    render(<AppShell role={role}>Secret</AppShell>);
    expect(screen.queryByText('Secret')).toBeNull();
    expect(router.replace).toHaveBeenCalledWith(home);
  });

  test('conflict: a module disabled while it is open is replaced by an explanation', () => {
    const { rerender } = render(<AppShell module="chatEnabled">Secret</AppShell>);
    expect(screen.getByText('Secret')).toBeInTheDocument();
    auth.user = { ...member, chatEnabled: false };
    rerender(<AppShell module="chatEnabled">Secret</AppShell>);
    expect(screen.queryByText('Secret')).toBeNull();
    expect(screen.getByText('You don’t have access to this module')).toBeInTheDocument();
  });

  test('the Super Admin always has the File Manager but not Chat', () => {
    resetAuth(superAdmin);
    const { rerender } = render(<AppShell fill module="fileManagerEnabled">Secret</AppShell>);
    expect(screen.getByText('Secret')).toBeInTheDocument();
    rerender(<AppShell fill module="chatEnabled">Secret</AppShell>);
    expect(screen.queryByText('Secret')).toBeNull();
  });
});

describe('navigation', () => {
  test('lists only the enabled modules and marks the current page', () => {
    resetAuth({ ...member, fileManagerEnabled: false });
    location.pathname = '/chat';
    render(<AppShell>Page</AppShell>);
    expect(links()).toEqual(['/', '/chat']);
    expect(screen.getByRole('link', { current: 'page' })).toHaveAttribute('href', '/chat');
  });
  test('gives the Super Admin the admin pages', () => {
    resetAuth(superAdmin);
    render(<AppShell>Page</AppShell>);
    expect(links()).toEqual(['/super-admin', '/super-admin/users', '/files']);
    expect(screen.getByText('Super Admin')).toBeInTheDocument();
  });
});

describe('signing out', () => {
  test('calls logout', async () => {
    auth.logout.mockResolvedValue(undefined);
    render(<AppShell>Page</AppShell>);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(notify).not.toHaveBeenCalled();
  });
  test.each([['conflict: a 409', conflict('Try again.'), 'Try again.'], ['an unknown error', new Error('x'), 'Could not sign out.']])(
    '%s is shown', async (_label, cause, text) => {
      auth.logout.mockRejectedValue(cause);
      render(<AppShell>Page</AppShell>);
      await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(notify).toHaveBeenCalledWith('error', text));
    },
  );
});
