'use client';

import { useState } from 'react';
import { Users } from 'lucide-react';
import { formatDay, formatTime } from '../../utils/format';
import { Avatar, Button, Modal } from '../ui';
import { conversationName } from './functions';
import type { Conversation, Group, Message } from './types';

export function DeleteMessageDialog({ forEveryone, busy, onDelete, onClose }: {
  /** Whether this user may delete the message for everyone. */
  forEveryone: boolean; busy: boolean; onDelete: (scope: 'me' | 'everyone') => void; onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} title="Delete message?">
      <div className="flex flex-col gap-2">
        {forEveryone && <Button disabled={busy} onClick={() => onDelete('everyone')} variant="danger">Delete for everyone</Button>}
        <Button disabled={busy} onClick={() => onDelete('me')} variant={forEveryone ? 'secondary' : 'danger'}>Delete for me</Button>
        <Button onClick={onClose} variant="secondary">Cancel</Button>
      </div>
    </Modal>
  );
}

export function ForwardDialog({ conversations, busy, onForward, onClose }: {
  conversations: Conversation[]; busy: boolean; onForward: (conversationIds: string[]) => void; onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const available = conversations.filter(({ group, peer }) => group || peer.available);
  return (
    <Modal onClose={onClose} title="Forward to">
      <ul className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
        {available.map((conversation) => {
          const { id } = conversation;
          const name = conversationName(conversation);
          const checked = selected.includes(id);
          return (
            <li key={id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50">
                <input aria-label={name} checked={checked} className="size-4 accent-indigo-600" onChange={() => setSelected(checked ? selected.filter((item) => item !== id) : [...selected, id])} type="checkbox" />
                <Avatar icon={conversation.group ? Users : undefined} name={name} />
                <span className="truncate text-sm font-medium">{name}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={onClose} variant="secondary">Cancel</Button>
        <Button disabled={busy || selected.length === 0 || selected.length > 20} onClick={() => onForward(selected)}>{busy ? 'Sending…' : 'Forward'}</Button>
      </div>
    </Modal>
  );
}

/** Who has read a message in a group. */
export function MessageInfoDialog({ message, group, onClose }: { message: Message; group: Group; onClose: () => void }) {
  const describe = (time: string | null) => (time !== null && time >= message.createdAt);
  return (
    <Modal onClose={onClose} title="Message info">
      <p className="mb-2 text-sm text-slate-500">Sent {formatDay(message.createdAt)}, {formatTime(message.createdAt)}</p>
      <ul className="max-h-72 overflow-y-auto">
        {group.members.filter(({ id }) => id !== message.senderId).map(({ id, displayName, lastReadAt, lastDeliveredAt }) => (
          <li className="flex items-center gap-3 py-2 text-sm" key={id}>
            <Avatar name={displayName} />
            <span className="min-w-0 flex-1 truncate font-medium">{displayName}</span>
            <span className="text-xs text-slate-500">{describe(lastReadAt) ? 'Read' : describe(lastDeliveredAt) ? 'Delivered' : 'Not delivered'}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
