import { apiRoutes } from '../constants/api-routes';
import { sessionCookie, sessionRefreshLock } from '../constants/app';
import type { AppUser, SessionResponse } from '../types/auth';
import { bearer, publicApi } from './http';

/** Kept in memory only, so other scripts cannot read it from storage. */
let accessToken: string | null = null;
let pendingRefresh: Promise<SessionResponse> | null = null;

export const getAccessToken = () => accessToken;
export const setAccessToken = (token: string | null) => { accessToken = token; };

/** Tells proxy.ts who is signed in. Contains only the role, never a token. */
export function rememberRole(user: AppUser | null) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${sessionCookie.name}=${user?.role ?? ''}; Path=/; Max-Age=${user ? sessionCookie.maxAgeSeconds : 0}; SameSite=Lax${secure}`;
}

export async function fetchCurrentUser(): Promise<AppUser> {
  const { data } = await publicApi.get<{ user: AppUser }>(apiRoutes.auth.me, { headers: { Authorization: bearer(accessToken) } });
  return data.user;
}

/** Refresh tokens are single use, so simultaneous refreshes share one request, and tabs take turns. */
export function refreshSession(): Promise<SessionResponse> {
  if (pendingRefresh) return pendingRefresh;
  const send = async () => (await publicApi.post<SessionResponse>(apiRoutes.auth.refresh)).data;
  const locked = async () => (navigator.locks ? navigator.locks.request(sessionRefreshLock, send) : send());
  pendingRefresh = locked().finally(() => { pendingRefresh = null; });
  return pendingRefresh;
}
