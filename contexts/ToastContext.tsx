'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { limits, timing } from '../constants/app';

type Tone = 'success' | 'error';
interface Toast { id: number; tone: Tone; message: string }

const ToastContext = createContext<((tone: Tone, message: string) => void) | null>(null);
let nextId = 0;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);
  const notify = useCallback((tone: Tone, message: string) => {
    const id = ++nextId;
    setToasts((current) => [...current.slice(1 - limits.visibleToasts), { id, tone, message }]);
    setTimeout(() => dismiss(id), tone === 'error' ? timing.errorToast : timing.successToast);
  }, [dismiss]);

  // Re-opening the popover keeps messages above any modal dialog that is currently open.
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = container.current;
    if (!element || toasts.length === 0) return;
    element.showPopover();
    return () => element.hidePopover();
  }, [toasts]);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-auto right-4 bottom-4 m-0 w-[calc(100%-2rem)] max-w-sm flex-col gap-2 overflow-visible bg-transparent open:flex" popover="manual" ref={container}>
        {toasts.map((toast) => (
          <div className="pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-lg" key={toast.id} role={toast.tone === 'error' ? 'alert' : 'status'}>
            {toast.tone === 'error'
              ? <CircleAlert className="size-5 shrink-0 text-rose-600" />
              : <CircleCheck className="size-5 shrink-0 text-emerald-600" />}
            <p className="min-w-0 flex-1 break-words text-slate-700">{toast.message}</p>
            <button aria-label="Dismiss" className="text-slate-400 hover:text-slate-600" onClick={() => dismiss(toast.id)} type="button"><X className="size-4" /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error('useToast must be used inside ToastProvider.');
  return notify;
}
