'use client';

import { useEffect, useRef } from 'react';
import { X, type LucideIcon } from 'lucide-react';

const buttonStyles = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700',
  secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
};

export function Button({ variant = 'primary', className = '', type = 'button', ...props }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonStyles }) {
  return <button className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 ${buttonStyles[variant]} ${className}`} type={type} {...props} />;
}

export function IconButton({ label, icon: Icon, danger = false, ...props }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon; danger?: boolean }) {
  return (
    <button aria-label={label} className={`rounded-lg p-2 text-slate-500 transition focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-40 ${danger ? 'hover:bg-rose-50 hover:text-rose-600' : 'hover:bg-slate-100 hover:text-slate-900'}`} title={label} type="button" {...props}>
      <Icon className="size-4" />
    </button>
  );
}

export const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100';

export function Field({ label, hint, onChange, ...props }:
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> & { label: string; hint?: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input className={`mt-1.5 font-normal ${inputClass}`} onChange={(event) => onChange(event.target.value)} {...props} />
      {hint && <span className="mt-1 block text-xs font-normal text-slate-500">{hint}</span>}
    </label>
  );
}

export function Toggle({ label, checked, disabled, onChange }: {
  label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void;
}) {
  return (
    <button aria-checked={checked} aria-label={label} className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 ${checked ? 'bg-indigo-600' : 'bg-slate-300'}`} disabled={disabled} onClick={() => onChange(!checked)} role="switch" type="button">
      <span className={`size-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-5.5' : 'translate-x-0.5'}`} />
    </button>
  );
}

/** Native dialog: the browser provides focus trapping, Escape and background inertness. */
export function Modal({ title, onClose, wide = false, children }: {
  title: string; onClose: () => void; wide?: boolean; children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog aria-label={title} className={`m-auto max-h-[92dvh] w-[calc(100%-2rem)] flex-col rounded-2xl bg-white text-slate-900 shadow-xl backdrop:bg-slate-950/50 open:flex ${wide ? 'h-[92dvh] max-w-5xl' : 'max-w-md'}`} onCancel={(event) => { event.preventDefault(); onClose(); }} ref={dialog}>
      <header className="flex items-center gap-4 border-b border-slate-200 px-5 py-3.5">
        <h2 className="min-w-0 flex-1 truncate font-semibold">{title}</h2>
        <IconButton icon={X} label="Close" onClick={onClose} />
      </header>
      <div className={`min-h-0 flex-1 overflow-auto ${wide ? '' : 'p-5'}`}>{children}</div>
    </dialog>
  );
}

export function ConfirmDialog({ title, message, action, busy, onConfirm, onClose }: {
  title: string; message: string; action: string; busy: boolean; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} title={title}>
      <p className="text-sm leading-6 break-words text-slate-600">{message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button onClick={onClose} variant="secondary">Cancel</Button>
        <Button disabled={busy} onClick={onConfirm} variant="danger">{busy ? 'Working…' : action}</Button>
      </div>
    </Modal>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className="grid place-items-center px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-slate-100 text-slate-500"><Icon className="size-6" /></span>
      <h2 className="mt-4 font-semibold">{title}</h2>
      <div className="mt-1 max-w-sm text-sm leading-6 text-slate-500">{children}</div>
    </div>
  );
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-label="Loading" className="space-y-3 p-4" role="status">
      {Array.from({ length: rows }, (_, index) => <div className="h-11 animate-pulse rounded-lg bg-slate-100" key={index} />)}
    </div>
  );
}

export function Avatar({ name, online, icon: Icon }: { name: string; online?: boolean; icon?: LucideIcon }) {
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('');
  return (
    <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
      {Icon ? <Icon className="size-5" /> : initials}
      {online && <span aria-label="Online" className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-white bg-emerald-500" role="img" />}
    </span>
  );
}
