import { NextResponse, type NextRequest } from 'next/server';
import { homeByRole, pageRoutes, publicPages, sessionCookie, userRoles } from './constants/app';
import type { UserRole } from './types/auth';

const isRole = (value: string | undefined): value is UserRole => value !== undefined && Object.hasOwn(homeByRole, value);

/** The role a page is reserved for, or null when every signed-in user may open it. */
function requiredRole(pathname: string): UserRole | null {
  if (pathname === pageRoutes.superAdmin || pathname.startsWith(`${pageRoutes.superAdmin}/`)) return userRoles.superAdmin;
  if (pathname === pageRoutes.home) return userRoles.user;
  return null;
}

/**
 * Redirects visitors before a protected page is sent. New pages are protected unless they are listed in publicPages.
 * The session cookie can be edited by the visitor, so this never replaces the checks of the API, which
 * verifies the access token on every request. AppShell repeats these checks with the verified user.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Never redirect away from the login page or other public pages here: with an outdated cookie that would be an endless loop.
  if (publicPages.includes(pathname)) return NextResponse.next();

  const role = request.cookies.get(sessionCookie.name)?.value;
  if (!isRole(role)) return NextResponse.redirect(new URL(pageRoutes.login, request.url));

  const required = requiredRole(pathname);
  if (required && required !== role) return NextResponse.redirect(new URL(homeByRole[role], request.url));
  return NextResponse.next();
}

export const config = {
  // Everything except the API, Next.js internals and files with an extension.
  matcher: ['/((?!api/|_next/|.*\\.[^/]+$).*)'],
};
