import { vi } from 'vitest';
import type { RequestOptions } from '../../../contexts/AuthContext';
import type { AppUser } from '../../../types/auth';
import { member } from './fixtures';

/** Replaces contexts/AuthContext. Tests change `auth.user` and script the functions. */
export const auth = {
  user: member as AppUser | null,
  isLoading: false,
  login: vi.fn(),
  logout: vi.fn(),
  request: vi.fn(),
  requestBlob: vi.fn(),
  openSocket: vi.fn(),
};

export const useAuth = () => auth;
export const AuthProvider = ({ children }: { children: React.ReactNode }) => children;

export function resetAuth(user: AppUser | null = member) {
  auth.user = user;
  auth.isLoading = false;
  for (const mock of [auth.login, auth.logout, auth.request, auth.requestBlob, auth.openSocket]) mock.mockReset();
}

type Reply = (init?: RequestOptions) => unknown;

/** Answers `request` by "METHOD /path". Unknown requests fail the test that made them. */
export function answer(routes: Record<string, Reply>) {
  auth.request.mockImplementation(async (path: string, init?: RequestOptions) => {
    const key = `${init?.method ?? 'GET'} ${path}`;
    const reply = routes[key];
    if (!reply) throw new Error(`Unexpected request: ${key}`);
    return reply(init);
  });
}

export const callsTo = (method: string, path: string) =>
  auth.request.mock.calls.filter(([url, init]) => url === path && (init?.method ?? 'GET') === method);

export const bodyOf = (method: string, path: string) => callsTo(method, path).at(-1)![1].data;
