import { expect, test } from 'vitest';
import nextConfig from '../../../next.config';

test('forwards API requests to the backend', async () => {
  await expect(nextConfig.rewrites!()).resolves.toEqual([
    { source: '/api/:path*', destination: 'http://localhost:4000/api/:path*' },
  ]);
});

test('conflict: page routes are never captured by the API rewrite', async () => {
  const rewrites = await nextConfig.rewrites!();
  expect(Array.isArray(rewrites) && rewrites.every(({ source }) => source.startsWith('/api/'))).toBe(true);
});
