import { appName } from '../../constants/app';

/** The frame shared by the pages that are used without being signed in. */
export function AuthCard({ eyebrow, title, description, children }: {
  eyebrow: string; title: string; description: string; children: React.ReactNode;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f7fb] px-5 py-12 text-slate-900">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="mb-8 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-indigo-600 text-xl font-semibold text-white">{appName.charAt(0)}</div>
          <span className="text-sm font-semibold uppercase tracking-wide text-slate-700">{appName}</span>
        </div>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-indigo-600">{eyebrow}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">{description}</p>
        {children}
      </section>
    </main>
  );
}

export function AuthField({ label, onChange, ...props }:
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> & { label: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input className="mt-2 w-full rounded-xl border border-slate-300 px-3.5 py-3 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" onChange={(event) => onChange(event.target.value)} required {...props} />
    </label>
  );
}

export function AuthMessage({ tone, children }: { tone: 'error' | 'success'; children: React.ReactNode }) {
  const colors = tone === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800';
  return <p aria-live="polite" className={`rounded-xl border px-4 py-3 text-sm leading-6 ${colors}`}>{children}</p>;
}

export function AuthSubmit({ busy, busyLabel, children }: { busy: boolean; busyLabel: string; children: React.ReactNode }) {
  return (
    <button className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={busy} type="submit">
      {busy ? busyLabel : children}
    </button>
  );
}

export const authLinkClass = 'text-sm font-medium text-indigo-600 hover:text-indigo-800 hover:underline';
