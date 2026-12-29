'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, FolderOpen, MessageSquare, UserCheck, UserX, Users } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useAuth } from '../../contexts/AuthContext';
import { errorMessage } from '../../services/api';

interface Overview {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  chatEnabledUsers: number;
  fileManagerEnabledUsers: number;
}

const cards = [
  { key: 'totalUsers', label: 'Registered users', icon: Users },
  { key: 'activeUsers', label: 'Active', icon: UserCheck },
  { key: 'inactiveUsers', label: 'Inactive', icon: UserX },
  { key: 'chatEnabledUsers', label: 'Chat enabled', icon: MessageSquare },
  { key: 'fileManagerEnabledUsers', label: 'File Manager enabled', icon: FolderOpen },
] as const;

export default function OverviewPage() {
  return <AppShell role="SUPER_ADMIN"><OverviewPanel /></AppShell>;
}

function OverviewPanel() {
  const { request } = useAuth();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    request<{ overview: Overview }>('/api/super-admin/overview')
      .then((result) => { if (active) setOverview(result.overview); })
      .catch((cause) => { if (active) setError(errorMessage(cause, 'Could not load the overview.')); });
    return () => { active = false; };
  }, [request]);

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      <p className="mt-1 text-sm text-slate-500">Accounts and module access across the platform.</p>
      {error && <p className="mt-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</p>}
      <section aria-label="User totals" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map(({ key, label, icon: Icon }) => (
          <div className="rounded-2xl border border-slate-200 bg-white p-5" key={key}>
            <Icon className="size-5 text-indigo-600" />
            {overview
              ? <p className="mt-3 text-3xl font-semibold tabular-nums">{overview[key]}</p>
              : <div className="mt-3 h-9 w-12 animate-pulse rounded bg-slate-100" />}
            <p className="mt-1 text-sm text-slate-500">{label}</p>
          </div>
        ))}
      </section>
      <Link className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700" href="/super-admin/users">Manage users <ArrowRight className="size-4" /></Link>
    </>
  );
}
