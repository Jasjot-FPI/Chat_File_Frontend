import { act, renderHook, waitFor } from '@testing-library/react';
import { io } from 'socket.io-client';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { AuthProvider, useAuth } from '../../../contexts/AuthContext';
import type { AppUser } from '../../../types/auth';
import { FakeSocket } from '../helpers/fake-socket';
import { deferred, member } from '../helpers/fixtures';
import { failure, http, ok, type Reply } from '../helpers/http-mock';

vi.mock('socket.io-client', () => ({ io: vi.fn() }));

let sockets: FakeSocket[];
const session = (accessToken: string, user: AppUser = member) => ok({ accessToken, user });
const roleCookie = () => /session_role=(\w*)/.exec(document.cookie)?.[1];

const refresh = 'POST /api/auth/refresh';
const me = 'GET /api/auth/me';
const data = 'GET /api/data';

beforeEach(() => {
  sockets = [];
  document.cookie = 'session_role=; Max-Age=0';
  http.routes = { [refresh]: () => session('first') };
  vi.mocked(io).mockImplementation((() => {
    const socket = new FakeSocket();
    sockets.push(socket);
    return socket.asSocket();
  }) as unknown as typeof io);
});

async function start() {
  const hook = renderHook(() => useAuth(), { wrapper: AuthProvider });
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return hook;
}

/** The API accepts only this token on /api/data. */
const accept = (token: string) => {
  http.routes[data] = (config) => (config.headers.get('Authorization') === `Bearer ${token}` ? ok({ ok: true }) : failure(401, 'UNAUTHENTICATED'));
};

describe('session', () => {
  test('is restored on load', async () => {
    const { result } = await start();
    expect(result.current.user).toEqual(member);
  });

  test('stays signed out when it cannot be restored', async () => {
    http.routes[refresh] = () => failure(401, 'UNAUTHENTICATED');
    const { result } = await start();
    expect(result.current.user).toBeNull();
    expect(sockets).toHaveLength(0);
  });

  test('login returns the user and uses the new token', async () => {
    http.routes[refresh] = () => failure(401, 'UNAUTHENTICATED');
    http.routes['POST /api/auth/login'] = () => session('login');
    accept('login');
    const { result } = await start();
    await act(async () => { await expect(result.current.login('a@b.test', 'secret')).resolves.toEqual(member); });
    expect(result.current.user).toEqual(member);
    await expect(result.current.request('/api/data')).resolves.toEqual({ ok: true });
  });

  test('a failed login changes nothing', async () => {
    http.routes[refresh] = () => failure(401, 'UNAUTHENTICATED');
    http.routes['POST /api/auth/login'] = () => failure(401, 'INVALID_CREDENTIALS');
    const { result } = await start();
    await expect(result.current.login('a@b.test', 'wrong')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(result.current.user).toBeNull();
  });

  test('logout clears the user and closes the session socket', async () => {
    http.routes['POST /api/auth/logout'] = () => ({ status: 204 });
    const { result } = await start();
    await act(() => result.current.logout());
    expect(result.current.user).toBeNull();
    expect(sockets[0].disconnect).toHaveBeenCalled();
  });

  test('logout also signs out the other tabs and closes their sockets', async () => {
    http.routes['POST /api/auth/logout'] = () => ({ status: 204 });
    const [first, second] = [await start(), await start()];
    await act(() => first.result.current.logout());
    await waitFor(() => expect(second.result.current.user).toBeNull());
    expect(sockets).toHaveLength(2);
    sockets.forEach((socket) => expect(socket.disconnect).toHaveBeenCalled());
  });

  test('a failed logout keeps the user signed in', async () => {
    http.routes['POST /api/auth/logout'] = () => failure(500, 'INTERNAL');
    const { result } = await start();
    await expect(result.current.logout()).rejects.toMatchObject({ status: 500 });
    expect(result.current.user).toEqual(member);
  });
});

describe('the role cookie for proxy.ts', () => {
  test('follows the session and never contains the token', async () => {
    http.routes['POST /api/auth/logout'] = () => ({ status: 204 });
    const { result } = await start();
    expect(roleCookie()).toBe('USER');
    expect(document.cookie).not.toContain('first');
    await act(() => result.current.logout());
    expect(roleCookie()).toBeUndefined();
  });

  test('conflict: is removed when the session has expired', async () => {
    document.cookie = 'session_role=USER';
    http.routes[refresh] = () => failure(401, 'INVALID_REFRESH_TOKEN');
    await start();
    expect(roleCookie()).toBeUndefined();
  });

  test('is kept while the server is unavailable', async () => {
    document.cookie = 'session_role=USER';
    http.routes[refresh] = () => failure(503, 'UNAVAILABLE');
    await start();
    expect(roleCookie()).toBe('USER');
  });
});

describe('requests', () => {
  test('return JSON, nothing for 204, and blobs', async () => {
    accept('first');
    http.routes['DELETE /api/data'] = () => ({ status: 204 });
    http.routes['GET /api/blob'] = () => ({ status: 200, data: new Blob(['content']) });
    const { result } = await start();
    await expect(result.current.request('/api/data')).resolves.toEqual({ ok: true });
    await expect(result.current.request('/api/data', { method: 'DELETE' })).resolves.toBeUndefined();
    expect((await result.current.requestBlob('/api/blob')).size).toBe(7);
  });

  test('refresh an expired token and try again', async () => {
    const { result } = await start();
    accept('second');
    http.routes[refresh] = () => session('second');
    await act(async () => { await expect(result.current.request('/api/data')).resolves.toEqual({ ok: true }); });
    expect(http.count(data)).toBe(2);
  });

  test('conflict: simultaneous expired requests share one refresh, because refresh tokens are single use', async () => {
    const { result } = await start();
    http.send.mockClear();
    accept('second');
    const pending = deferred<Reply>();
    http.routes[refresh] = () => pending.promise;
    await act(async () => {
      const both = Promise.all([result.current.request('/api/data'), result.current.request('/api/data')]);
      await waitFor(() => expect(http.count(refresh)).toBe(1));
      pending.resolve(session('second'));
      await expect(both).resolves.toEqual([{ ok: true }, { ok: true }]);
    });
    expect(http.count(refresh)).toBe(1);
  });

  test('conflict: tabs take turns refreshing through a browser lock', async () => {
    const request = vi.fn((_name: string, work: () => unknown) => work());
    vi.stubGlobal('navigator', Object.create(navigator, { locks: { value: { request } } }));
    await start();
    expect(request).toHaveBeenCalledWith('session-refresh', expect.any(Function));
  });

  test('conflict: when another session already used the refresh token the user is signed out', async () => {
    const { result } = await start();
    accept('never');
    http.routes[refresh] = () => failure(401, 'UNAUTHENTICATED');
    await act(async () => { await expect(result.current.request('/api/data')).rejects.toMatchObject({ status: 401 }); });
    expect(result.current.user).toBeNull();
  });

  test('a refresh that fails for another reason keeps the user signed in', async () => {
    const { result } = await start();
    accept('never');
    http.routes[refresh] = () => failure(503, 'UNAVAILABLE');
    await act(async () => { await expect(result.current.request('/api/data')).rejects.toMatchObject({ status: 503 }); });
    expect(result.current.user).toEqual(member);
  });

  test('conflict: a 409 is passed on without a refresh or a retry', async () => {
    const { result } = await start();
    http.send.mockClear();
    http.routes[data] = () => failure(409, 'CONFLICT');
    await expect(result.current.request('/api/data')).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });
    expect(http.send).toHaveBeenCalledTimes(1);
  });

  test('conflict: a module disabled meanwhile updates the user', async () => {
    const { result } = await start();
    http.routes[data] = () => failure(403, 'MODULE_DISABLED');
    http.routes[me] = () => ok({ user: { ...member, chatEnabled: false } });
    await act(async () => { await expect(result.current.request('/api/data')).rejects.toMatchObject({ status: 403 }); });
    await waitFor(() => expect(result.current.user?.chatEnabled).toBe(false));
  });
});

describe('sockets', () => {
  test('connect to the namespace with the current token', async () => {
    const { result } = await start();
    expect(io).toHaveBeenCalledWith(`${window.location.origin}/session`, expect.anything());
    result.current.openSocket('/chat');
    const [url, options] = vi.mocked(io).mock.calls.at(-1) as unknown as [string, { auth: (provide: (value: object) => void) => void }];
    expect(url).toBe(`${window.location.origin}/chat`);
    const provide = vi.fn();
    options.auth(provide);
    expect(provide).toHaveBeenCalledWith({ token: 'first' });
  });

  test('conflict: permission changes made by an admin are applied at once', async () => {
    const { result } = await start();
    await sockets[0].receive('session:updated', { user: { ...member, fileManagerEnabled: false } });
    expect(result.current.user?.fileManagerEnabled).toBe(false);
  });

  test('conflict: a session ended elsewhere signs the user out', async () => {
    const { result } = await start();
    await sockets[0].receive('session:ended');
    expect(result.current.user).toBeNull();
  });

  test('an expired token is refreshed before reconnecting', async () => {
    await start();
    await sockets[0].receive('connect_error', { data: { code: 'UNAUTHENTICATED' } });
    await waitFor(() => expect(sockets[0].connect).toHaveBeenCalledTimes(1));
  });

  test('conflict: a socket that reconnected during the refresh is not connected twice', async () => {
    await start();
    http.send.mockClear();
    sockets[0].connected = true;
    await sockets[0].receive('connect_error', { data: { code: 'UNAUTHENTICATED' } });
    await waitFor(() => expect(http.count(refresh)).toBe(1));
    await act(async () => { await Promise.resolve(); });
    expect(sockets[0].connect).not.toHaveBeenCalled();
  });

  test('a disabled module reloads the user', async () => {
    const { result } = await start();
    http.routes[me] = () => ok({ user: { ...member, chatEnabled: false } });
    await sockets[0].receive('connect_error', { data: { code: 'MODULE_DISABLED' } });
    await waitFor(() => expect(result.current.user?.chatEnabled).toBe(false));
  });

  test('returning to the window reloads the user', async () => {
    const { result } = await start();
    http.routes[me] = () => ok({ user: { ...member, displayName: 'Renamed' } });
    act(() => { window.dispatchEvent(new Event('focus')); });
    await waitFor(() => expect(result.current.user?.displayName).toBe('Renamed'));
  });
});

test('useAuth needs its provider', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(() => renderHook(() => useAuth())).toThrow('useAuth must be used inside AuthProvider.');
  log.mockRestore();
});
