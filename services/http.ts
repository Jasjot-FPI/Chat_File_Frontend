import axios, { AxiosError, type AxiosInstance, type AxiosResponse } from 'axios';
import { errorCodes } from '../constants/app';
import { ApiError } from './api-error';

export const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? '';

interface ErrorBody {
  error?: { code?: string; message?: string; fields?: { message: string }[] };
}

/** The API sends `{ success: true, data }`. Callers only see the data. */
function unwrap(response: AxiosResponse): AxiosResponse {
  const body: unknown = response.data;
  if (response.status === 204) response.data = undefined;
  else if (typeof body === 'object' && body !== null && 'success' in body && 'data' in body) response.data = body.data;
  return response;
}

/** Errors of blob requests arrive as a blob too. */
async function readErrorBody(data: unknown): Promise<ErrorBody> {
  let body = data;
  if (data instanceof Blob) {
    try { body = JSON.parse(await data.text()); } catch { return {}; }
  }
  return typeof body === 'object' && body !== null ? body : {};
}

/** Turns every failure into an ApiError, so no other code depends on Axios. */
async function toApiError(cause: unknown): Promise<never> {
  if (!(cause instanceof AxiosError)) throw cause;
  if (!cause.response) {
    throw new ApiError(0, errorCodes.network, 'The server could not be reached. Check your connection and try again.', { cause });
  }
  const { error } = await readErrorBody(cause.response.data);
  const message = error?.fields?.[0]?.message ?? error?.message ?? 'The request failed.';
  throw new ApiError(cause.response.status, error?.code ?? errorCodes.requestFailed, message, { cause });
}

export function createHttpClient(): AxiosInstance {
  const client = axios.create({ baseURL: apiBaseUrl, withCredentials: true });
  client.interceptors.response.use(unwrap, toApiError);
  return client;
}

/** For signing in, refreshing and signing out: no access token and no automatic refresh. */
export const publicApi = createHttpClient();

export const bearer = (token: string | null) => (token ? `Bearer ${token}` : undefined);

/** For everything after signing in: adds the access token, and refreshes it once when it has expired. */
export function createAuthApi({ getToken, refresh, onModuleDisabled }: {
  getToken: () => string | null; refresh: () => Promise<void>; onModuleDisabled: () => void;
}): AxiosInstance {
  const client = createHttpClient();

  client.interceptors.request.use((config) => {
    config.headers.set('Authorization', bearer(getToken()));
    return config;
  });

  client.interceptors.response.use(undefined, async (error: unknown) => {
    if (!(error instanceof ApiError)) throw error;
    if (error.code === errorCodes.moduleDisabled) onModuleDisabled();
    const config = error.cause instanceof AxiosError ? error.cause.config : undefined;
    if (error.status !== 401 || !config) throw error;

    await refresh();
    config.headers.set('Authorization', bearer(getToken()));
    return publicApi.request(config); // The public client never refreshes, so this cannot loop.
  });

  return client;
}
