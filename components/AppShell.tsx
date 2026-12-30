'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { FolderOpen, House, LayoutDashboard, LogOut, MessageSquare, ShieldOff, Users, type LucideIcon } from 'lucide-react';
import { appName, pageRoutes, userRoles } from '../constants/app';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { errorMessage } from '../services/api-error';
import type { AppUser, ModuleKey, UserRole } from '../types/auth';
import { canUseModule } from '../utils/access';
import { homePath } from './auth/functions';
import { Avatar, EmptyState } from './ui';

type NavItem = { href: (typeof pageRoutes)[keyof typeof pageRoutes]; label: string; icon: LucideIcon };

function navigationFor(user: AppUser): NavItem[] {
  if (user.role === userRoles.superAdmin) {
    return [
      { href: pageRoutes.superAdmin, label: 'Overview', icon: LayoutDashboard },
      { href: pageRoutes.users, label: 'Users', icon: Users },
      { href: pageRoutes.chat, label: 'Chat', icon: MessageSquare },
      { href: pageRoutes.files, label: 'File Manager', icon: FolderOpen },
    ];
  }
  const items: NavItem[] = [{ href: pageRoutes.home, label: 'Home', icon: House }];
  if (user.chatEnabled) items.push({ href: pageRoutes.chat, label: 'Chat', icon: MessageSquare });
  if (user.fileManagerEnabled) items.push({ href: pageRoutes.files, label: 'File Manager', icon: FolderOpen });
  return items;
}

/**
 * Signed-in layout. Pages are shown only to the given role (any role when omitted) and,
 * when set, to users with the module. The Super Admin always has every module.
 * proxy.ts already redirects by role; this repeats it with the verified user and follows changes while
 * the page is open. Neither protects data: the API enforces the same rules on every request.
 */
export function AppShell({ role, module, fill = false, children }: {
  role?: UserRole; module?: ModuleKey; fill?: boolean; children: React.ReactNode;
}) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const notify = useToast();

  useEffect(() => {
    if (isLoading) return;
    if (!user) router.replace(pageRoutes.login);
    else if (role && user.role !== role) router.replace(homePath(user));
  }, [isLoading, role, router, user]);

  if (isLoading || !user || (role && user.role !== role)) {
    return (
      <div className="grid h-dvh place-items-center" role="status">
        <span aria-label="Loading your workspace" className="size-8 animate-spin rounded-full border-3 border-slate-200 border-t-indigo-600" />
      </div>
    );
  }

  const signOut = () => logout().catch((cause) => notify('error', errorMessage(cause, 'Could not sign out.')));
  const allowed = !module || canUseModule(user, module);

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <aside className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 md:w-60 md:flex-col md:items-stretch md:border-r md:border-b-0 md:p-4">
        <div className="flex items-center gap-3 md:mb-6 md:px-2">
          <span className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-white"><MessageSquare className="size-5" /></span>
          <span className="hidden font-semibold md:block">{appName}</span>
        </div>
        <nav aria-label="Main" className="flex flex-1 gap-1 md:flex-col">
          {navigationFor(user).map(({ href, label, icon: Icon }) => (
            <Link aria-current={pathname === href ? 'page' : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${pathname === href ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`} href={href} key={href}>
              <Icon className="size-5" /><span className="hidden sm:block">{label}</span>
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 md:border-t md:border-slate-200 md:pt-4">
          <span className="hidden md:block"><Avatar name={user.displayName} /></span>
          <div className="hidden min-w-0 flex-1 md:block">
            <p className="truncate text-sm font-medium">{user.displayName}</p>
            <p className="truncate text-xs text-slate-500">{user.role === userRoles.superAdmin ? 'Super Admin' : user.email}</p>
          </div>
          <button aria-label="Sign out" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" onClick={signOut} title="Sign out" type="button"><LogOut className="size-5" /></button>
        </div>
      </aside>
      <main className={`min-h-0 min-w-0 flex-1 ${fill ? 'overflow-hidden' : 'overflow-auto'}`}>
        {!allowed ? (
          <EmptyState icon={ShieldOff} title="You don’t have access to this module">
            Ask your Super Admin to enable it. It will open here as soon as access is granted.
          </EmptyState>
        ) : fill ? children : <div className="mx-auto max-w-6xl p-5 sm:p-8">{children}</div>}
      </main>
    </div>
  );
}
