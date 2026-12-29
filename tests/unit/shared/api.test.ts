import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiError, apiFetch, apiRequest, errorMessage } from '../../../services/api';

const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const sentHeaders = () => fetchMock.mock.calls[0][1].headers as Headers;

describe('apiFetch', () => {
  test('sends cookies, the token and a JSON content type', async () => {
    fetchMock.mockResolvedValue(json({}));
    await apiFetch('/api/x', 'token', { method: 'POST', body: '{}' });
    expect(fetchMock).toHaveBeenCalledWith('/api/x', expect.objectContaining({ method: 'POST', credentials: 'include' }));
    expect(sentHeaders().get('authorization')).toBe('Bearer token');
    expect(sentHeaders().get('content-type')).toBe('application/json');
  });

  test('keeps a content type set by the caller', async () => {
    fetchMock.mockResolvedValue(json({}));
    await apiFetch('/api/x', null, { body: 'a', headers: { 'content-type': 'text/plain' } });
    expect(sentHeaders().get('content-type')).toBe('text/plain');
    expect(sentHeaders().has('authorization')).toBe(false);
  });

  test('leaves the content type of form data to the browser', async () => {
    fetchMock.mockResolvedValue(json({}));
    await apiFetch('/api/x', null, { body: new FormData() });
    expect(sentHeaders().has('content-type')).toBe(false);
  });

  test('reports an unreachable server', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed'));
    await expect(apiFetch('/api/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  test('conflict: a 409 keeps the status, code and message of the server', async () => {
    fetchMock.mockResolvedValue(json({ error: { code: 'CONFLICT', message: 'Already exists.' } }, 409));
    const error = await apiFetch('/api/x').catch((cause) => cause);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ name: 'ApiError', status: 409, code: 'CONFLICT', message: 'Already exists.' });
  });

  test('prefers the message of the first invalid field', async () => {
    fetchMock.mockResolvedValue(json({ error: { code: 'INVALID', message: 'Invalid.', fields: [{ message: 'Name is short.' }] } }, 400));
    await expect(apiFetch('/api/x')).rejects.toThrow('Name is short.');
  });

  test.each([['not JSON', '<html>'], ['null', 'null'], ['empty', '{}']])('falls back when the error body is %s', async (_label, body) => {
    fetchMock.mockResolvedValue(new Response(body, { status: 502 }));
    await expect(apiFetch('/api/x')).rejects.toMatchObject({ status: 502, code: 'REQUEST_FAILED', message: 'The request failed.' });
  });
});

describe('apiRequest', () => {
  test('returns the parsed body', async () => {
    fetchMock.mockResolvedValue(json({ a: 1 }));
    await expect(apiRequest('/api/x')).resolves.toEqual({ a: 1 });
  });
  test('returns undefined for 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(apiRequest('/api/x')).resolves.toBeUndefined();
  });
});

test('errorMessage only trusts API errors', () => {
  expect(errorMessage(new ApiError(409, 'CONFLICT', 'Taken.'), 'Fallback')).toBe('Taken.');
  expect(errorMessage(new Error('internal detail'), 'Fallback')).toBe('Fallback');
});
