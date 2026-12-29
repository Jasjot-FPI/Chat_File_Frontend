'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Pencil, Search, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import { AppShell } from '../../../components/AppShell';
import { Button, ConfirmDialog, EmptyState, Field, IconButton, inputClass, Modal, SkeletonRows, Toggle } from '../../../components/ui';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { errorMessage } from '../../../services/api';
import { formatDate } from '../../../utils/format';

interface ManagedUser {
  id: string;
  displayName: string;
  email: string;
  isActive: boolean;
  chatEnabled: boolean;
  fileManagerEnabled: boolean;
  createdAt: string;
}

type UserUpdate = Partial<Pick<ManagedUser, 'displayName' | 'email' | 'isActive' | 'chatEnabled' | 'fileManagerEnabled'>>;
type Dialog = { type: 'create' } | { type: 'edit' | 'password' | 'deactivate'; user: ManagedUser };

const filters = {
  all: { label: 'All users', matches: () => true },
  active: { label: 'Active', matches: (user: ManagedUser) => user.isActive },
  inactive: { label: 'Inactive', matches: (user: ManagedUser) => !user.isActive },
  chat: { label: 'Chat enabled', matches: (user: ManagedUser) => user.chatEnabled },
  files: { label: 'File Manager enabled', matches: (user: ManagedUser) => user.fileManagerEnabled },
};

export default function UsersPage() {
  return <AppShell role="SUPER_ADMIN"><UsersPanel /></AppShell>;
}

function UsersPanel() {
  const { request } = useAuth();
  const notify = useToast();
  const [users, setUsers] = useState<ManagedUser[] | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<keyof typeof filters>('all');
  const [version, setVersion] = useState(0);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const reload = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      request<{ users: ManagedUser[] }>(`/api/super-admin/users${query}`)
        .then((result) => { if (active) { setUsers(result.users); setError(''); } })
        .catch((cause) => { if (active) setError(errorMessage(cause, 'Could not load users.')); });
    }, search ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [request, search, version]);

  async function update(user: ManagedUser, change: UserUpdate, message: string) {
    setBusyId(user.id);
    try {
      const result = await request<{ user: ManagedUser }>(`/api/super-admin/users/${user.id}`, { method: 'PATCH', body: JSON.stringify(change) });
      setUsers((current) => current?.map((item) => (item.id === user.id ? result.user : item)) ?? null);
      notify('success', message);
      setDialog(null);
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not update the user.'));
    } finally {
      setBusyId('');
    }
  }

  const visible = users?.filter(filters[filter].matches);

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
          <select aria-label="Filter users" className={`${inputClass} sm:w-52`} onChange={(event) => setFilter(event.target.value as keyof typeof filters)} value={filter}>
            {Object.entries(filters).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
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
                <tr>{['Name', 'Email', 'Status', 'Chat', 'File Manager', 'Created', 'Actions'].map((heading) => <th className="px-4 py-3 font-medium" key={heading} scope="col">{heading}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((user) => (
                  <tr key={user.id}>
                    <td className="max-w-48 truncate px-4 py-3 font-medium">{user.displayName}</td>
                    <td className="max-w-60 truncate px-4 py-3 text-slate-600">{user.email}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${user.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{user.isActive ? 'Active' : 'Inactive'}</span></td>
                    <td className="px-4 py-3"><Toggle checked={user.chatEnabled} disabled={busyId === user.id} label={`Chat access for ${user.displayName}`} onChange={(chatEnabled) => update(user, { chatEnabled }, `Chat ${chatEnabled ? 'enabled' : 'disabled'} for ${user.displayName}.`)} /></td>
                    <td className="px-4 py-3"><Toggle checked={user.fileManagerEnabled} disabled={busyId === user.id} label={`File Manager access for ${user.displayName}`} onChange={(fileManagerEnabled) => update(user, { fileManagerEnabled }, `File Manager ${fileManagerEnabled ? 'enabled' : 'disabled'} for ${user.displayName}.`)} /></td>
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

const passwordHint = 'At least 12 characters. Share it with the user privately.';

function DialogActions({ busy, label, onClose }: { busy: boolean; label: string; onClose: () => void }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button onClick={onClose} variant="secondary">Cancel</Button>
      <Button disabled={busy} type="submit">{busy ? 'Saving…' : label}</Button>
    </div>
  );
}

function CreateUserDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { request } = useAuth();
  const notify = useToast();
  const [form, setForm] = useState({ displayName: '', email: '', password: '', chatEnabled: false, fileManagerEnabled: false });
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await request('/api/super-admin/users', { method: 'POST', body: JSON.stringify(form) });
      notify('success', `Account created for ${form.displayName}.`);
      onCreated();
      onClose();
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not create the user.'));
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} title="Create user">
      <form className="space-y-4" onSubmit={submit}>
        <Field autoComplete="off" label="Name" maxLength={100} minLength={2} onChange={(displayName) => setForm({ ...form, displayName })} required value={form.displayName} />
        <Field autoComplete="off" label="Email" onChange={(email) => setForm({ ...form, email })} required type="email" value={form.email} />
        <Field autoComplete="new-password" hint={passwordHint} label="Initial password" minLength={12} onChange={(password) => setForm({ ...form, password })} required type="password" value={form.password} />
        <div className="space-y-3 rounded-lg bg-slate-50 p-4 text-sm font-medium text-slate-700">
          <div className="flex items-center justify-between">Chat access<Toggle checked={form.chatEnabled} label="Chat access" onChange={(chatEnabled) => setForm({ ...form, chatEnabled })} /></div>
          <div className="flex items-center justify-between">File Manager access<Toggle checked={form.fileManagerEnabled} label="File Manager access" onChange={(fileManagerEnabled) => setForm({ ...form, fileManagerEnabled })} /></div>
        </div>
        <DialogActions busy={busy} label="Create user" onClose={onClose} />
      </form>
    </Modal>
  );
}

function EditUserDialog({ user, busy, onSave, onClose }: { user: ManagedUser; busy: boolean; onSave: (change: UserUpdate) => void; onClose: () => void }) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [email, setEmail] = useState(user.email);
  return (
    <Modal onClose={onClose} title="Edit user">
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); onSave({ displayName, email }); }}>
        <Field label="Name" maxLength={100} minLength={2} onChange={setDisplayName} required value={displayName} />
        <Field label="Email" onChange={setEmail} required type="email" value={email} />
        <DialogActions busy={busy} label="Save changes" onClose={onClose} />
      </form>
    </Modal>
  );
}

function PasswordDialog({ user, onClose }: { user: ManagedUser; onClose: () => void }) {
  const { request } = useAuth();
  const notify = useToast();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await request(`/api/super-admin/users/${user.id}/reset-password`, { method: 'POST', body: JSON.stringify({ password }) });
      notify('success', `Password changed for ${user.displayName}.`);
      onClose();
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not reset the password.'));
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} title={`Reset password for ${user.displayName}`}>
      <form className="space-y-4" onSubmit={submit}>
        <Field autoComplete="new-password" hint={passwordHint} label="New password" minLength={12} onChange={setPassword} required type="password" value={password} />
        <p className="text-sm text-slate-500">They will need the new password the next time they sign in.</p>
        <DialogActions busy={busy} label="Reset password" onClose={onClose} />
      </form>
    </Modal>
  );
}
