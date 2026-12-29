
'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { io, type Socket } from 'socket.io-client';
import {
  ApiError,
  apiBaseUrl,
  apiFetch,
  apiRequest,
} from '../services/api';

export type UserRole = 'SUPER_ADMIN' | 'USER';

export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  chatEnabled: boolean;
  fileManagerEnabled: boolean;
}

interface SessionResponse {
  accessToken: string;
  user: AppUser;
}

interface AuthContextValue {
  user: AppUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AppUser>;
  logout: () => Promise<void>;
  request: <T>(path: string, init?: RequestInit) => Promise<T>;
  requestBlob: (path: string) => Promise<Blob>;
  openSocket: (namespace: '/chat' | '/session') => Socket;
}

const AuthContext = createContext<AuthContextValue | null>(null);

let pendingRefresh: Promise<SessionResponse> | null = null;

/**
 * Refresh tokens are single use, so simultaneous refreshes
 * share one request.
 */
function refreshSession(): Promise<SessionResponse> {
  if (pendingRefresh) return pendingRefresh;

  const send = () =>
    apiRequest<SessionResponse>(
      '/api/auth/refresh',
      undefined,
      { method: 'POST' }
    );

  const locked = async () =>
    navigator.locks
      ? navigator.locks.request('session-refresh', send)
      : send();

  pendingRefresh = locked().finally(() => {
    pendingRefresh = null;
  });

  return pendingRefresh;
}

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const accessToken = useRef<string | null>(null);

  const installSession = useCallback(
    (session: SessionResponse | null) => {
      accessToken.current = session?.accessToken ?? null;
      setUser(session?.user ?? null);
    },
    []
  );

  const refresh = useCallback(async () => {
    const session = await refreshSession().catch(
      (error: unknown) => {
        if (
          error instanceof ApiError &&
          error.status === 401
        ) {
          installSession(null);
        }

        throw error;
      }
    );

    installSession(session);
  }, [installSession]);

  useEffect(() => {
    let active = true;

    refreshSession()
      .then((session) => {
        if (active) installSession(session);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [installSession]);

  const login = useCallback(
    async (
      email: string,
      password: string
    ): Promise<AppUser> => {
      const session = await apiRequest<SessionResponse>(
        '/api/auth/login',
        undefined,
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }
      );

      installSession(session);
      return session.user;
    },
    [installSession]
  );

  const logout = useCallback(async () => {
    await apiRequest<void>(
      '/api/auth/logout',
      undefined,
      { method: 'POST' }
    );

    installSession(null);
  }, [installSession]);

  const syncUser = useCallback(async () => {
    const result = await apiRequest<{ user: AppUser }>(
      '/api/auth/me',
      accessToken.current
    );

    setUser(result.user);
  }, []);

  const send = useCallback(
    async (
      path: string,
      init?: RequestInit
    ): Promise<Response> => {
      try {
        return await apiFetch(
          path,
          accessToken.current,
          init
        );
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;

        if (error.code === 'MODULE_DISABLED') {
          void syncUser().catch(() => undefined);
        }

        if (error.status !== 401) throw error;

        await refresh();

        return apiFetch(
          path,
          accessToken.current,
          init
        );
      }
    },
    [refresh, syncUser]
  );

  const request = useCallback(
    async <T,>(
      path: string,
      init?: RequestInit
    ): Promise<T> => {
      const response = await send(path, init);

      return (
        response.status === 204
          ? undefined
          : await response.json()
      ) as T;
    },
    [send]
  );

  const requestBlob = useCallback(
    async (path: string) => (await send(path)).blob(),
    [send]
  );

  // Socket.IO uses the backend's public URL when configured.
  const openSocket = useCallback(
    (namespace: '/chat' | '/session'): Socket => {
      const socketBaseUrl =
        process.env.NEXT_PUBLIC_SOCKET_URL ||
        apiBaseUrl ||
        window.location.origin;

      const socket = io(
        `${socketBaseUrl}${namespace}`,
        {
          auth: (provide) => {
            provide({
              token: accessToken.current,
            });
          },
        }
      );

      socket.on(
        'connect_error',
        (
          error: Error & {
            data?: { code?: string };
          }
        ) => {
          if (error.data?.code === 'UNAUTHENTICATED') {
            refresh()
              .then(() => {
                if (!socket.connected) {
                  socket.connect();
                }
              })
              .catch(() => undefined);
          } else if (
            error.data?.code === 'MODULE_DISABLED'
          ) {
            void syncUser().catch(() => undefined);
          }
        }
      );

      return socket;
    },
    [refresh, syncUser]
  );

  // Keep the user interface synchronized with permission changes.
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;

    const socket = openSocket('/session');

    socket.on(
      'session:updated',
      (event: { user: AppUser }) => {
        setUser(event.user);
      }
    );

    socket.on('session:ended', () => {
      installSession(null);
    });

    const onFocus = () => {
      void request<{ user: AppUser }>('/api/auth/me')
        .then((result) => setUser(result.user))
        .catch(() => undefined);
    };

    window.addEventListener('focus', onFocus);

    return () => {
      window.removeEventListener('focus', onFocus);
      socket.off();
      socket.disconnect();
    };
  }, [
    userId,
    openSocket,
    installSession,
    request,
  ]);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      login,
      logout,
      request,
      requestBlob,
      openSocket,
    }),
    [
      user,
      isLoading,
      login,
      logout,
      request,
      requestBlob,
      openSocket,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used inside AuthProvider.'
    );
  }

  return context;
}
