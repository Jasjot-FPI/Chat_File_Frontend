import { NextRequest } from 'next/server';
import { describe, expect, test } from 'vitest';
import { pageRoutes, publicPages } from '../../../constants/app';
import { config, proxy } from '../../../proxy';

/** Returns the redirect target, or null when the page is sent. */
function visit(path: string, role?: string): string | null {
  const headers = role === undefined ? undefined : { cookie: `session_role=${role}` };
  const location = proxy(new NextRequest(`http://app.test${path}`, { headers })).headers.get('location');
  return location && new URL(location).pathname;
}

const allPages = Object.values(pageRoutes);

describe('proxy', () => {
  test.each(allPages.filter((path) => !publicPages.includes(path)))('sends visitors from %s to the login page', (path) => {
    expect(visit(path)).toBe('/login');
    expect(visit(path, '')).toBe('/login');
    expect(visit(path, 'toString')).toBe('/login');
  });

  test('protects pages that are added later', () => { expect(visit('/reports/2026')).toBe('/login'); });

  test.each(['/login', '/forgot-password'])('conflict: %s never redirects, so an outdated cookie cannot cause a loop', (path) => {
    expect([visit(path), visit(path, 'USER'), visit(path, 'SUPER_ADMIN')]).toEqual([null, null, null]);
  });

  test.each([
    ['USER', { '/': null, '/chat': null, '/files': null, '/super-admin': '/', '/super-admin/users': '/' }],
    ['SUPER_ADMIN', { '/': '/super-admin', '/chat': null, '/files': null, '/super-admin': null, '/super-admin/users': null }],
  ])('sends a %s only to pages of that role', (role, expected) => {
    expect(Object.fromEntries(Object.keys(expected).map((path) => [path, visit(path, role)]))).toEqual(expected);
  });

  test('covers pages, but not the API, Next.js files or assets', () => {
    const matches = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);
    expect(allPages.filter((path) => !matches(path))).toEqual([]);
    expect(['/api/auth/login', '/_next/static/a.js', '/favicon.ico'].filter(matches)).toEqual([]);
  });
});
