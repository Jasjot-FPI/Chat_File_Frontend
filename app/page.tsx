'use client';

import Link from 'next/link';
import { ArrowRight, FolderOpen, LayoutGrid, MessageSquare } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { EmptyState } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';

const modules = [
  { key: 'chatEnabled', href: '/chat', title: 'Chat', description: 'Message your colleagues in real time.', icon: MessageSquare },
  { key: 'fileManagerEnabled', href: '/files', title: 'File Manager', description: 'Store, preview and organize shared files.', icon: FolderOpen },
] as const;

export default function HomePage() {
  const { user } = useAuth();
  const enabled = modules.filter((module) => user?.[module.key]);

  return (
    <AppShell role="USER">
      <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user?.displayName}</h1>
      {enabled.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white">
          <EmptyState icon={LayoutGrid} title="No modules are assigned to you yet">
            Your account is active, but Chat and File Manager are both turned off. Ask your Super Admin to enable what you need.
          </EmptyState>
        </section>
      ) : (
        <section aria-label="Your modules" className="mt-6 grid gap-4 sm:grid-cols-2">
          {enabled.map(({ href, title, description, icon: Icon }) => (
            <Link className="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-indigo-300 hover:shadow-sm" href={href} key={href}>
              <span className="grid size-11 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Icon className="size-6" /></span>
              <h2 className="mt-4 flex items-center gap-2 text-lg font-semibold">{title}<ArrowRight className="size-4 text-slate-400 transition group-hover:translate-x-1 group-hover:text-indigo-600" /></h2>
              <p className="mt-1 text-sm text-slate-500">{description}</p>
            </Link>
          ))}
        </section>
      )}
    </AppShell>
  );
}
