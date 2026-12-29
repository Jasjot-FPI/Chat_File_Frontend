export const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; fields?: { message: string }[] };
}

/** Sends a request and returns the raw response, throwing ApiError for any failure. */
export async function apiFetch(path: string, accessToken?: string | null, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (typeof init.body === 'string' && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (accessToken) headers.set('authorization', `Bearer ${accessToken}`);

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'The server could not be reached. Check your connection and try again.');
  }
  if (!response.ok) {
    const { error } = (await response.json().catch(() => ({})) ?? {}) as ErrorBody;
    const message = error?.fields?.[0]?.message ?? error?.message ?? 'The request failed.';
    throw new ApiError(response.status, error?.code ?? 'REQUEST_FAILED', message);
  }
  return response;
}

export async function apiRequest<T>(path: string, accessToken?: string | null, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, accessToken, init);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof ApiError ? cause.message : fallback;
}
