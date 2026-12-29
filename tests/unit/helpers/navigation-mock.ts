import { vi } from 'vitest';

/** Replaces next/navigation. */
export const router = { replace: vi.fn(), push: vi.fn() };
export const location = { pathname: '/', search: '' };
export const useRouter = () => router;
export const usePathname = () => location.pathname;
export const useSearchParams = () => new URLSearchParams(location.search);
