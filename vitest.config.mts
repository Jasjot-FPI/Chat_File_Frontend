import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** Unit tests only. The API, sockets and Next.js router are mocked, so no backend is needed. */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Creates jsdom once per worker instead of once per file, which is much faster on Windows.
    pool: 'vmThreads',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/unit/helpers/setup.ts'],
    clearMocks: true,
    unstubGlobals: true,
    env: { NEXT_PUBLIC_API_URL: '', NEXT_PUBLIC_SOCKET_URL: '' },
    coverage: {
      include: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}', 'contexts/**/*.tsx', 'services/**/*.ts', 'utils/**/*.ts', 'constants/**/*.ts', 'next.config.ts', 'proxy.ts'],
    },
  },
});
