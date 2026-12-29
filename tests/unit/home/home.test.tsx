import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import HomePage from '../../../app/page';
import { resetAuth } from '../helpers/auth-mock';
import { member } from '../helpers/fixtures';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));
beforeEach(() => resetAuth());

describe('home', () => {
  const modules = () => screen.queryByRole('region', { name: 'Your modules' })?.querySelectorAll('a').length ?? 0;
  test('greets the user and links to the enabled modules', () => {
    const { rerender } = render(<HomePage />);
    expect(screen.getByRole('heading', { name: 'Welcome, Mia Member' })).toBeInTheDocument();
    expect(modules()).toBe(2);
    resetAuth({ ...member, chatEnabled: false });
    rerender(<HomePage />);
    expect(modules()).toBe(1);
  });
  test('conflict: explains when every module was turned off', () => {
    resetAuth({ ...member, chatEnabled: false, fileManagerEnabled: false });
    render(<HomePage />);
    expect(screen.getByText('No modules are assigned to you yet')).toBeInTheDocument();
  });
});
