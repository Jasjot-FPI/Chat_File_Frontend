'use client';

import { useState, type FormEvent } from 'react';
import { apiRoutes } from '../../constants/api-routes';
import { limits } from '../../constants/app';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { errorMessage } from '../../services/api-error';
import { Button, Field, Modal, Toggle } from '../ui';
import type { ManagedUser, UserUpdate } from './types';

const passwordHint = `At least ${limits.passwordMinLength} characters. Share it with the user privately.`;
const phoneHint = 'Needed to reset a forgotten password with an OTP.';

function DialogActions({ busy, label, onClose }: { busy: boolean; label: string; onClose: () => void }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button onClick={onClose} variant="secondary">Cancel</Button>
      <Button disabled={busy} type="submit">{busy ? 'Saving…' : label}</Button>
    </div>
  );
}

export function CreateUserDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { request } = useAuth();
  const notify = useToast();
  const [form, setForm] = useState({ displayName: '', email: '', phone: '', password: '', chatEnabled: false, fileManagerEnabled: false });
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await request(apiRoutes.superAdmin.users, { method: 'POST', data: form });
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
        <Field autoComplete="off" label="Name" maxLength={limits.userNameMaxLength} minLength={limits.userNameMinLength} onChange={(displayName) => setForm({ ...form, displayName })} required value={form.displayName} />
        <Field autoComplete="off" label="Email" onChange={(email) => setForm({ ...form, email })} required type="email" value={form.email} />
        <Field autoComplete="off" hint={phoneHint} label="Mobile number (optional)" onChange={(phone) => setForm({ ...form, phone })} type="tel" value={form.phone} />
        <Field autoComplete="new-password" hint={passwordHint} label="Initial password" minLength={limits.passwordMinLength} onChange={(password) => setForm({ ...form, password })} required type="password" value={form.password} />
        <div className="space-y-3 rounded-lg bg-slate-50 p-4 text-sm font-medium text-slate-700">
          <div className="flex items-center justify-between">Chat access<Toggle checked={form.chatEnabled} label="Chat access" onChange={(chatEnabled) => setForm({ ...form, chatEnabled })} /></div>
          <div className="flex items-center justify-between">File Manager access<Toggle checked={form.fileManagerEnabled} label="File Manager access" onChange={(fileManagerEnabled) => setForm({ ...form, fileManagerEnabled })} /></div>
        </div>
        <DialogActions busy={busy} label="Create user" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function EditUserDialog({ user, busy, onSave, onClose }: { user: ManagedUser; busy: boolean; onSave: (change: UserUpdate) => void; onClose: () => void }) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone ?? '');
  return (
    <Modal onClose={onClose} title="Edit user">
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); onSave({ displayName, email, phone }); }}>
        <Field label="Name" maxLength={limits.userNameMaxLength} minLength={limits.userNameMinLength} onChange={setDisplayName} required value={displayName} />
        <Field label="Email" onChange={setEmail} required type="email" value={email} />
        <Field hint={phoneHint} label="Mobile number (optional)" onChange={setPhone} type="tel" value={phone} />
        <DialogActions busy={busy} label="Save changes" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function PasswordDialog({ user, onClose }: { user: ManagedUser; onClose: () => void }) {
  const { request } = useAuth();
  const notify = useToast();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await request(apiRoutes.superAdmin.resetPassword(user.id), { method: 'POST', data: { password } });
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
        <Field autoComplete="new-password" hint={passwordHint} label="New password" minLength={limits.passwordMinLength} onChange={setPassword} required type="password" value={password} />
        <p className="text-sm text-slate-500">They will need the new password the next time they sign in.</p>
        <DialogActions busy={busy} label="Reset password" onClose={onClose} />
      </form>
    </Modal>
  );
}
