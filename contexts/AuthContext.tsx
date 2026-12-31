'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AxiosRequestConfig } from 'axios';
import { io, type Socket } from 'socket.io-client';
import { apiRoutes } from '../constants/api-routes';
import { errorCodes, signOutChannel, socketEvents, socketNamespaces } from '../constants/app';
import { ApiError } from '../services/api-error';
import { apiBaseUrl, createAuthApi, publicApi } from '../services/http';
import { fetchCurrentUser, getAccessToken, refreshSession, rememberRole, setAccessToken } from '../services/session';
import type { AppUser, SessionResponse } from '../types/auth';
import { socketUrl } from '../utils/socket-url';

export type RequestOptions = Pick<AxiosRequestConfig, 'method' | 'data'>;
type SocketNamespace = (typeof socketNamespaces)[keyof typeof socketNamespaces];

interface AuthContextValue {
  user: AppUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AppUser>;
  logout: () => Promise<void>;
  request: <T>(path: string, options?: RequestOptions) => Promise<T>;
  requestBlob: (path: string) => Promise<Blob>;
  openSocket: (namespace: SocketNamespace) => Socket;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // The cookie is written before React renders, so redirects that follow already pass proxy.ts.
  const applyUser = useCallback((next: AppUser | null) => {
    rememberRole(next);
    setUser(next);
  }, []);

  const installSession = useCallback((session: SessionResponse | null) => {
    setAccessToken(session?.accessToken ?? null);
    applyUser(session?.user ?? null);
  }, [applyUser]);

  const refresh = useCallback(async () => {
    try {
      installSession(await refreshSession());
    } catch (error) {
      // Any other failure, such as an unreachable server, does not mean the session has ended.
      if (error instanceof ApiError && error.status === 401) installSession(null);
      throw error;
    }
  }, [installSession]);

  const syncUser = useCallback(() => {
    fetchCurrentUser().then(applyUser).catch(() => undefined);
  }, [applyUser]);

  const [authApi] = useState(() => createAuthApi({ getToken: getAccessToken, refresh, onModuleDisabled: syncUser }));

  useEffect(() => {
    let active = true;
    refreshSession()
      .then((session) => { if (active) installSession(session); })
      .catch((error: unknown) => { if (active && error instanceof ApiError && error.status === 401) installSession(null); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [installSession]);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await publicApi.post<SessionResponse>(apiRoutes.auth.login, { email, password });
    installSession(data);
    return data.user;
  }, [installSession]);

  const logout = useCallback(async () => {
    await publicApi.post(apiRoutes.auth.logout);
    installSession(null);
    const channel = new BroadcastChannel(signOutChannel);
    channel.postMessage(null);
    channel.close();
  }, [installSession]);

  // All tabs share one session. A tab that stayed signed in would also keep the user online in Chat.
  useEffect(() => {
    const channel = new BroadcastChannel(signOutChannel);
    channel.onmessage = () => installSession(null);
    return () => channel.close();
  }, [installSession]);

  const request = useCallback(async <T,>(path: string, options?: RequestOptions): Promise<T> => (
    (await authApi.request<T>({ ...options, url: path })).data
  ), [authApi]);

  const requestBlob = useCallback(async (path: string) => (
    (await authApi.get<Blob>(path, { responseType: 'blob' })).data
  ), [authApi]);

  const openSocket = useCallback((namespace: SocketNamespace): Socket => {
    const baseUrl = socketUrl(process.env.NEXT_PUBLIC_SOCKET_URL || apiBaseUrl, window.location);
    const socket = io(`${baseUrl}${namespace}`, {
      auth: (provide) => { provide({ token: getAccessToken() }); },
    });

    socket.on('connect_error', (error: Error & { data?: { code?: string } }) => {
      if (error.data?.code === errorCodes.unauthenticated) {
        refresh().then(() => { if (!socket.connected) socket.connect(); }).catch(() => undefined);
      } else if (error.data?.code === errorCodes.moduleDisabled) {
        syncUser();
      }
    });
    return socket;
  }, [refresh, syncUser]);

  // Keep the user interface synchronized with permission changes.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const socket = openSocket(socketNamespaces.session);
    socket.on(socketEvents.sessionUpdated, (event: { user: AppUser }) => applyUser(event.user));
    socket.on(socketEvents.sessionEnded, () => installSession(null));

    const onFocus = () => {
      request<{ user: AppUser }>(apiRoutes.auth.me).then((result) => applyUser(result.user)).catch(() => undefined);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      socket.off();
      socket.disconnect();
    };
  }, [userId, openSocket, applyUser, installSession, request]);

  const value = useMemo(
    () => ({ user, isLoading, login, logout, request, requestBlob, openSocket }),
    [user, isLoading, login, logout, request, requestBlob, openSocket],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
