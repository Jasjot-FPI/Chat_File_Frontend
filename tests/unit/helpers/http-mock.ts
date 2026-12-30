import axios, { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { vi } from 'vitest';
import { publicApi } from '../../../services/http';

export interface Reply { status: number; data?: unknown }
export type Route = (config: InternalAxiosRequestConfig) => Reply | Promise<Reply>;

/** What the API sends: `{ success: true, data }`, or `{ success: false, error }`. */
export const ok = (data: unknown, status = 200): Reply => ({ status, data: { success: true, data } });
export const failure = (status: number, code: string, message = code): Reply => ({ status, data: { success: false, error: { code, message } } });

const keyOf = (config: InternalAxiosRequestConfig) => `${(config.method ?? 'get').toUpperCase()} ${config.url}`;

/** Takes the place of the network. Set `http.routes`; unknown requests fail. */
export const http = {
  routes: {} as Record<string, Route>,
  send: vi.fn(async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    const route = http.routes[keyOf(config)];
    if (!route) throw new Error(`Unexpected request: ${keyOf(config)}`);
    const { status, data } = await route(config);
    const response: AxiosResponse = { status, data, statusText: '', headers: new AxiosHeaders(), config };
    if (status >= 400) throw new AxiosError('Failed', undefined, config, undefined, response);
    return response;
  }),
  count: (key: string) => http.send.mock.calls.filter(([config]) => keyOf(config) === key).length,
};

// The default is copied by clients created later; publicApi already exists.
axios.defaults.adapter = http.send;
publicApi.defaults.adapter = http.send;
