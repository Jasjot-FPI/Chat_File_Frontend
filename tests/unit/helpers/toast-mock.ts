import { vi } from 'vitest';

/** Replaces contexts/ToastContext. */
export const notify = vi.fn();
export const useToast = () => notify;
export const ToastProvider = ({ children }: { children: React.ReactNode }) => children;
