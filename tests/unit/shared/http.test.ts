import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { failure, http, ok } from '../helpers/http-mock';
import { ApiError, errorMessage } from '../../../services/api-error';
import { createAuthApi, publicApi } from '../../../services/http';

const path = '/api/x';
const tokenOf = (config: InternalAxiosRequestConfig) => config.headers.get('Authorization');
beforeEach(() => { http.routes = {}; });

describe('every client', () => {
  test('sends cookies and JSON, without a token on the public client', async () => {
    http.routes[`POST ${path}`] = () => ok({});
    await publicApi.post(path, { a: 1 });
    const config = http.send.mock.calls[0][0];
    expect(config.withCredentials).toBe(true);
    expect(config.data).toBe('{"a":1}');
    expect(config.headers.getContentType()).toMatch('application/json');
    expect(tokenOf(config)).toBeUndefined();
  });

  test('leaves form data unchanged', async () => {
    http.routes[`POST ${path}`] = () => ok({});
    const form = new FormData();
    await publicApi.post(path, form);
    expect(http.send.mock.calls[0][0].data).toBe(form);
  });

  test.each([
    ['the data of a success response', { success: true, data: { a: 1 } }, 200, { a: 1 }],
    ['a body without the success wrapper', { a: 1 }, 200, { a: 1 }],
    ['nothing for 204', '', 204, undefined],
  ])('returns %s', async (_label, data, status, expected) => {
    http.routes[`GET ${path}`] = () => ({ status, data });
    expect((await publicApi.get(path)).data).toEqual(expected);
  });

  test('reports an unreachable server', async () => {
    http.routes[`GET ${path}`] = () => { throw new AxiosError('Network Error'); };
    await expect(publicApi.get(path)).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  test('conflict: a 409 keeps the status, code and message of the server', async () => {
    http.routes[`GET ${path}`] = () => failure(409, 'CONFLICT', 'Already exists.');
    const error = await publicApi.get(path).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ name: 'ApiError', status: 409, code: 'CONFLICT', message: 'Already exists.' });
  });

  test('prefers the message of the first invalid field', async () => {
    http.routes[`GET ${path}`] = () => ({ status: 400, data: { error: { code: 'INVALID', message: 'Invalid.', fields: [{ message: 'Name is short.' }] } } });
    await expect(publicApi.get(path)).rejects.toThrow('Name is short.');
  });

  test('reads the error of a blob request', async () => {
    http.routes[`GET ${path}`] = () => ({ status: 404, data: new Blob([JSON.stringify(failure(404, 'NOT_FOUND', 'File is gone.').data)]) });
    await expect(publicApi.get(path)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'File is gone.' });
  });

  test.each([['HTML', '<html>'], ['null', null], ['empty', {}], ['an unreadable blob', new Blob(['<html>'])]])('falls back when the error body is %s', async (_label, data) => {
    http.routes[`GET ${path}`] = () => ({ status: 502, data });
    await expect(publicApi.get(path)).rejects.toMatchObject({ status: 502, code: 'REQUEST_FAILED', message: 'The request failed.' });
  });
});

describe('the authenticated client', () => {
  let token: string;
  const refresh = vi.fn();
  const onModuleDisabled = vi.fn();
  const create = () => createAuthApi({ getToken: () => token, refresh, onModuleDisabled });
  beforeEach(() => {
    token = 'old';
    refresh.mockImplementation(async () => { token = 'new'; });
  });

  test('refreshes once and repeats the request with the same body and the new token', async () => {
    http.routes[`POST ${path}`] = (config) => (tokenOf(config) === 'Bearer new' ? ok(config.data) : failure(401, 'UNAUTHENTICATED'));
    expect((await create().post(path, { a: 1 })).data).toBe('{"a":1}');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(http.send.mock.calls.map(([config]) => config.method)).toEqual(['post', 'post']);
  });

  test('conflict: a request that is refused again fails instead of looping', async () => {
    http.routes[`GET ${path}`] = () => failure(401, 'UNAUTHENTICATED');
    await expect(create().get(path)).rejects.toMatchObject({ status: 401 });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(http.send).toHaveBeenCalledTimes(2);
  });

  test('conflict: a disabled module is reported without a refresh', async () => {
    http.routes[`GET ${path}`] = () => failure(403, 'MODULE_DISABLED');
    await expect(create().get(path)).rejects.toMatchObject({ status: 403 });
    expect(onModuleDisabled).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });
});

test('errorMessage only trusts API errors', () => {
  expect(errorMessage(new ApiError(409, 'CONFLICT', 'Taken.'), 'Fallback')).toBe('Taken.');
  expect(errorMessage(new Error('internal detail'), 'Fallback')).toBe('Fallback');
});
