'use client';

import { useState, type FormEvent } from 'react';
import { Search, ShieldCheck, ShieldOff, UserMinus, UserPlus } from 'lucide-react';
import { apiRoutes } from '../../constants/api-routes';
import { limits } from '../../constants/app';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { errorMessage } from '../../services/api-error';
import { Avatar, Button, ConfirmDialog, Field, IconButton, inputClass, Modal, SkeletonRows } from '../ui';
import type { Contact, Conversation, Group, GroupMember } from './types';
import { useContacts } from './useContacts';

/** Selected people stay selected while searching for others. */
function PeoplePicker({ selected, exclude = [], onChange }: { selected: Contact[]; exclude?: string[]; onChange: (selected: Contact[]) => void }) {
  const [search, setSearch] = useState('');
  const contacts = useContacts(search)?.filter((contact) => !exclude.includes(contact.id));
  const isSelected = (contact: Contact) => selected.some((item) => item.id === contact.id);
  const toggle = (contact: Contact) => onChange(isSelected(contact) ? selected.filter((item) => item.id !== contact.id) : [...selected, contact]);

  return (
    <div>
      <label className="relative block">
        <Search className="absolute top-2.5 left-3 size-4 text-slate-400" />
        <input aria-label="Search members" className={`${inputClass} pl-9`} onChange={(event) => setSearch(event.target.value)} placeholder="Search people" type="search" value={search} />
      </label>
      <p className="mt-2 text-xs text-slate-500">{selected.length === 0 ? 'No one selected' : `Selected: ${selected.map((contact) => contact.displayName).join(', ')}`}</p>
      <div className="mt-2 h-56 overflow-y-auto rounded-lg border border-slate-200">
        {!contacts ? <SkeletonRows rows={3} /> : contacts.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">No one found.</p> : (
          <ul>
            {contacts.map((contact) => (
              <li key={contact.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50">
                  <input aria-label={contact.displayName} checked={isSelected(contact)} className="size-4 accent-indigo-600" onChange={() => toggle(contact)} type="checkbox" />
                  <Avatar name={contact.displayName} />
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{contact.displayName}</span><span className="block truncate text-xs text-slate-500">{contact.email}</span></span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function CreateGroupDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (conversation: Conversation) => void }) {
  const { request } = useAuth();
  const notify = useToast();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<Contact[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { conversation } = await request<{ conversation: Conversation }>(apiRoutes.chat.groups, { method: 'POST', data: { name, memberIds: selected.map((contact) => contact.id) } });
      onCreated(conversation);
      onClose();
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not create the group.'));
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} title="New group">
      <form className="space-y-4" onSubmit={submit}>
        <Field autoComplete="off" label="Group name" maxLength={limits.groupNameLength} onChange={setName} required value={name} />
        <PeoplePicker onChange={setSelected} selected={selected} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} variant="secondary">Cancel</Button>
          <Button disabled={busy || !name.trim() || selected.length === 0} type="submit">{busy ? 'Creating…' : 'Create group'}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** The server announces every change to all members, which updates `group`. */
export function GroupInfoDialog({ groupId, group, userId, onClose }: { groupId: string; group: Group; userId: string; onClose: () => void }) {
  const { request } = useAuth();
  const notify = useToast();
  const [name, setName] = useState(group.name);
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<Contact[]>([]);
  const [removing, setRemoving] = useState<GroupMember | null>(null);
  const [busy, setBusy] = useState(false);
  const me = group.members.find((member) => member.id === userId);
  const isAdmin = me?.isAdmin ?? false;

  async function change(method: 'POST' | 'PATCH' | 'DELETE', path: string, data?: object): Promise<boolean> {
    setBusy(true);
    try {
      await request(path, { method, data });
      return true;
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not change the group.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addSelected() {
    if (!await change('POST', apiRoutes.chat.groupMembers(groupId), { userIds: selected.map((contact) => contact.id) })) return;
    setSelected([]);
    setAdding(false);
  }

  async function remove(member: GroupMember) {
    const removed = await change('DELETE', apiRoutes.chat.groupMember(groupId, member.id));
    setRemoving(null);
    if (removed && member.id === userId) onClose();
  }

  if (removing) {
    const leaving = removing.id === userId;
    return (
      <ConfirmDialog
        action={leaving ? 'Leave group' : 'Remove'}
        busy={busy}
        message={leaving ? `You will no longer see “${group.name}” or its messages.` : `${removing.displayName} will no longer see this group or its messages.`}
        onClose={() => setRemoving(null)}
        onConfirm={() => remove(removing)}
        title={leaving ? 'Leave group?' : `Remove ${removing.displayName}?`}
      />
    );
  }

  if (adding) {
    return (
      <Modal onClose={() => setAdding(false)} title="Add members">
        <PeoplePicker exclude={group.members.map((member) => member.id)} onChange={setSelected} selected={selected} />
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setAdding(false)} variant="secondary">Cancel</Button>
          <Button disabled={busy || selected.length === 0} onClick={addSelected}>{busy ? 'Adding…' : 'Add'}</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose} title={group.name}>
      {isAdmin && (
        <form className="mb-5 flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); void change('PATCH', apiRoutes.chat.group(groupId), { name }); }}>
          <div className="flex-1"><Field autoComplete="off" label="Group name" maxLength={limits.groupNameLength} onChange={setName} required value={name} /></div>
          <Button disabled={busy || !name.trim() || name.trim() === group.name} type="submit">Save</Button>
        </form>
      )}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{group.members.length} {group.members.length === 1 ? 'member' : 'members'}</h3>
        {isAdmin && <Button onClick={() => setAdding(true)} variant="secondary"><UserPlus className="size-4" />Add members</Button>}
      </div>
      <ul className="mt-3 max-h-72 overflow-y-auto">
        {group.members.map((member) => (
          <li className="flex items-center gap-3 py-2" key={member.id}>
            <Avatar name={member.displayName} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{member.id === userId ? 'You' : member.displayName}</span><span className="block truncate text-xs text-slate-500">{member.email}</span></span>
            {member.isAdmin && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Admin</span>}
            {isAdmin && member.id !== userId && (
              <span className="flex">
                <IconButton disabled={busy} icon={member.isAdmin ? ShieldOff : ShieldCheck} label={member.isAdmin ? `Dismiss ${member.displayName} as admin` : `Make ${member.displayName} admin`} onClick={() => change('PATCH', apiRoutes.chat.groupMember(groupId, member.id), { isAdmin: !member.isAdmin })} />
                <IconButton danger disabled={busy} icon={UserMinus} label={`Remove ${member.displayName}`} onClick={() => setRemoving(member)} />
              </span>
            )}
          </li>
        ))}
      </ul>
      {me && <Button className="mt-5 w-full" onClick={() => setRemoving(me)} variant="danger">Leave group</Button>}
    </Modal>
  );
}
