'use client';

import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Pencil, Search, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import { apiRoutes } from '../../constants/api-routes';
import { timing } from '../../constants/app';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { errorMessage } from '../../services/api-error';
import { formatDate } from '../../utils/format';
import { Button, ConfirmDialog, EmptyState, IconButton, inputClass, SkeletonRows, Toggle } from '../ui';
import { accessMessage, replaceUser, userFilters, type UserFilter } from './functions';
import type { ManagedUser, UserUpdate } from './types';
import { CreateUserDialog, EditUserDialog, PasswordDialog } from './UserDialogs';

type Dialog = { type: 'create' } | { type: 'edit' | 'password' | 'deactivate'; user: ManagedUser };

export function UsersPanel() {
  const { request } = useAuth();
  const notify = useToast();
  const [users, setUsers] = useState<ManagedUser[] | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [version, setVersion] = useState(0);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const reload = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      request<{ users: ManagedUser[] }>(apiRoutes.superAdmin.searchUsers(search.trim()))
        .then((result) => { if (active) { setUsers(result.users); setError(''); } })
        .catch((cause) => { if (active) setError(errorMessage(cause, 'Could not load users.')); });
    }, search ? timing.searchDelay : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [request, search, version]);

  async function update(user: ManagedUser, change: UserUpdate, message: string) {
    setBusyId(user.id);
    try {
      const result = await request<{ user: ManagedUser }>(apiRoutes.superAdmin.user(user.id), { method: 'PATCH', data: change });
      setUsers((current) => replaceUser(current, result.user));
      notify('success', message);
      setDialog(null);
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not update the user.'));
    } finally {
      setBusyId('');
    }
  }

  const visible = users?.filter(userFilters[filter].matches);

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="mt-1 text-sm text-slate-500">Create accounts and choose which modules each person can use.</p>
        </div>
        <Button onClick={() => setDialog({ type: 'create' })}><UserPlus className="size-4" />Create user</Button>
      </header>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row">
          <label className="relative flex-1">
            <Search className="absolute top-2.5 left-3 size-4 text-slate-400" />
            <input aria-label="Search by name or email" className={`${inputClass} pl-9`} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or email" type="search" value={search} />
          </label>
          <select aria-label="Filter users" className={`${inputClass} sm:w-52`} onChange={(event) => setFilter(event.target.value as UserFilter)} value={filter}>
            {Object.entries(userFilters).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>

        {error ? (
          <div className="p-8 text-center text-sm text-rose-700" role="alert"><p>{error}</p><Button className="mt-4" onClick={reload} variant="secondary">Try again</Button></div>
        ) : !visible ? <SkeletonRows /> : visible.length === 0 ? (
          <EmptyState icon={Users} title={search || filter !== 'all' ? 'No matching users' : 'No users yet'}>
            {search || filter !== 'all' ? 'Try a different search or filter.' : 'Create the first account to get started.'}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500">
                <tr>{['Name', 'Email', 'Mobile', 'Status', 'Chat', 'File Manager', 'Created', 'Actions'].map((heading) => <th className="px-4 py-3 font-medium" key={heading} scope="col">{heading}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((user) => (
                  <tr key={user.id}>
                    <td className="max-w-48 truncate px-4 py-3 font-medium">{user.displayName}</td>
                    <td className="max-w-60 truncate px-4 py-3 text-slate-600">{user.email}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{user.phone ?? '—'}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${user.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{user.isActive ? 'Active' : 'Inactive'}</span></td>
                    <td className="px-4 py-3"><Toggle checked={user.chatEnabled} disabled={busyId === user.id} label={`Chat access for ${user.displayName}`} onChange={(chatEnabled) => update(user, { chatEnabled }, accessMessage('Chat', chatEnabled, user))} /></td>
                    <td className="px-4 py-3"><Toggle checked={user.fileManagerEnabled} disabled={busyId === user.id} label={`File Manager access for ${user.displayName}`} onChange={(fileManagerEnabled) => update(user, { fileManagerEnabled }, accessMessage('File Manager', fileManagerEnabled, user))} /></td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDate(user.createdAt)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <IconButton icon={Pencil} label={`Edit ${user.displayName}`} onClick={() => setDialog({ type: 'edit', user })} />
                      <IconButton icon={KeyRound} label={`Reset password for ${user.displayName}`} onClick={() => setDialog({ type: 'password', user })} />
                      {user.isActive
                        ? <IconButton danger icon={UserX} label={`Deactivate ${user.displayName}`} onClick={() => setDialog({ type: 'deactivate', user })} />
                        : <IconButton disabled={busyId === user.id} icon={UserCheck} label={`Activate ${user.displayName}`} onClick={() => update(user, { isActive: true }, `${user.displayName} can sign in again.`)} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {dialog?.type === 'create' && <CreateUserDialog onClose={() => setDialog(null)} onCreated={reload} />}
      {dialog?.type === 'edit' && <EditUserDialog busy={busyId === dialog.user.id} onClose={() => setDialog(null)} onSave={(change) => update(dialog.user, change, 'User details saved.')} user={dialog.user} />}
      {dialog?.type === 'password' && <PasswordDialog onClose={() => setDialog(null)} user={dialog.user} />}
      {dialog?.type === 'deactivate' && (
        <ConfirmDialog action="Deactivate" busy={busyId === dialog.user.id} message={`${dialog.user.displayName} will be signed out now and unable to sign in. Their messages and files are kept.`} onClose={() => setDialog(null)} onConfirm={() => update(dialog.user, { isActive: false }, `${dialog.user.displayName} was deactivated.`)} title="Deactivate this account?" />
      )}
    </>
  );
}
