import { readdirSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { publicPages } from '../../../constants/app';
import type { AppUser } from '../../../types/auth';
import { auth, resetAuth } from './auth-mock';
import { FakeSocket } from './fake-socket';
import { member, superAdmin } from './fixtures';
import { location, router } from './navigation-mock';

const people = {
  'a visitor': null,
  'a user with every module': member,
  'a user with only Chat': { ...member, fileManagerEnabled: false },
  'a user with only File Manager': { ...member, chatEnabled: false },
  'a user without modules': { ...member, chatEnabled: false, fileManagerEnabled: false },
  'the Super Admin': superAdmin,
} satisfies Record<string, AppUser | null>;
type Person = keyof typeof people;

/** 'shown' is the page, 'denied' is the missing module message, and a path is a redirect. */
type Outcome = 'shown' | 'denied' | `/${string}`;

/** Every route that has a page in the app directory. */
export const appRoutes = () => readdirSync('app', { recursive: true, encoding: 'utf8' })
  .map((file) => `/${file.replaceAll('\\', '/')}`)
  .filter((file) => /\/page\.(tsx|ts|jsx|js)$/.test(file))
  .map((file) => file.replace(/\/page\.\w+$/, '') || '/')
  .sort();

/** Checks who can open a route. The calling file must mock AuthContext, ToastContext and next/navigation. */
export function describeRoute(path: string, { Page, heading, api, outcomes }: {
  Page: () => React.ReactNode; heading: string; api: string[]; outcomes: Record<Person, Outcome>;
}) {
  const denied = 'You don’t have access to this module';
  const isPublic = publicPages.includes(path);
  let socket: FakeSocket;

  function signInAs(user: AppUser | null) {
    resetAuth(user);
    socket = new FakeSocket();
    auth.openSocket.mockReturnValue(socket.asSocket());
    auth.request.mockReturnValue(new Promise(() => undefined)); // Loading: only the route itself is tested here.
  }

  describe(`route ${path}`, () => {
    const title = () => screen.queryByRole('heading', { name: heading });
    beforeEach(() => { signInAs(null); location.pathname = path; location.search = ''; });

    test.each(Object.entries(outcomes) as [Person, Outcome][])('for %s: %s', async (person, outcome) => {
      signInAs(people[person]);
      render(<Page />);

      if (outcome.startsWith('/')) {
        expect(router.replace.mock.calls).toEqual([[outcome]]);
        if (!isPublic) expect(title()).toBeNull();
      } else {
        expect(router.replace).not.toHaveBeenCalled();
        expect(screen.queryByText(denied) !== null).toBe(outcome === 'denied');
        expect(title() !== null).toBe(outcome === 'shown');
      }

      if (outcome === 'shown') {
        if (path === '/chat') await socket.receive('connect');
        await vi.waitFor(() => expect(auth.request.mock.calls.map(([url]) => url)).toEqual(api));
      } else {
        expect(auth.request).not.toHaveBeenCalled();
        expect(auth.openSocket).not.toHaveBeenCalled();
      }
    });

    test('does not redirect or load data while the session is being restored', () => {
      auth.isLoading = true;
      render(<Page />);
      expect(router.replace).not.toHaveBeenCalled();
      expect(auth.request).not.toHaveBeenCalled();
      expect(title() !== null).toBe(isPublic);
    });

    const allowed = (Object.keys(outcomes) as Person[]).find((person) => people[person] && outcomes[person] === 'shown');
    if (!allowed || isPublic) return; // Public pages have no menu and need no session.

    test('is marked as the current page in a menu that only has existing routes', () => {
      signInAs(people[allowed]);
      render(<Page />);
      const links = [...screen.getByRole('navigation', { name: 'Main' }).querySelectorAll('a')];
      expect(links.filter((link) => link.getAttribute('aria-current') === 'page').map((link) => link.getAttribute('href'))).toEqual([path]);
      expect(appRoutes()).toEqual(expect.arrayContaining(links.map((link) => link.getAttribute('href'))));
    });

    test('conflict: a session that ends while the page is open leads to the login page', () => {
      signInAs(people[allowed]);
      const { rerender } = render(<Page />);
      expect(title()).toBeInTheDocument();
      auth.user = null;
      rerender(<Page />);
      expect(title()).toBeNull();
      expect(router.replace).toHaveBeenCalledWith('/login');
    });
  });
}
