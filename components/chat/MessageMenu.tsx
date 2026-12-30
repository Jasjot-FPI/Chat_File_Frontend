'use client';

import { useEffect, useRef } from 'react';
import { Copy, Forward, Info, Pencil, Reply, Trash2, type LucideIcon } from 'lucide-react';
import { quickReactions } from '../../constants/emojis';
import type { Message } from './types';
import { useDismiss } from './useDismiss';

export type MessageAction = 'reply' | 'copy' | 'edit' | 'forward' | 'info' | 'delete';

const items: Record<MessageAction, { label: string; icon: LucideIcon }> = {
  reply: { label: 'Reply', icon: Reply },
  copy: { label: 'Copy', icon: Copy },
  edit: { label: 'Edit', icon: Pencil },
  forward: { label: 'Forward', icon: Forward },
  info: { label: 'Message info', icon: Info },
  delete: { label: 'Delete', icon: Trash2 },
};

const width = 256;
const maxHeight = 320;

/** Opens next to the button that was clicked, above it when there is no room below. */
export function MessageMenu({ message, userId, anchor, actions, canReact, onAction, onReact, onClose }: {
  message: Message;
  userId: string;
  anchor: DOMRect;
  actions: MessageAction[];
  canReact: boolean;
  onAction: (action: MessageAction) => void;
  onReact: (emoji: string | null) => void;
  onClose: () => void;
}) {
  const panel = useDismiss<HTMLDivElement>(onClose);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);

  const mine = message.reactions?.find((reaction) => reaction.userId === userId)?.emoji;
  const left = Math.max(8, Math.min(anchor.right - width / 2, window.innerWidth - width - 8));
  const vertical = anchor.bottom + maxHeight > window.innerHeight
    ? { bottom: Math.min(window.innerHeight - anchor.top + 4, Math.max(8, window.innerHeight - maxHeight - 8)) }
    : { top: anchor.bottom + 4 };

  return (
    <div aria-label="Message options" className="fixed z-20 rounded-xl border border-slate-200 bg-white py-1 text-slate-900 shadow-xl" ref={panel} role="dialog" style={{ left, width, ...vertical }}>
      {canReact && <div className="flex justify-between border-b border-slate-200 px-2 pb-1">
        {quickReactions.map((emoji, index) => (
          <button aria-label={`React with ${emoji}`} aria-pressed={emoji === mine} className={`rounded-lg p-1 text-2xl hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 ${emoji === mine ? 'bg-indigo-100' : ''}`} key={emoji} onClick={() => onReact(emoji === mine ? null : emoji)} ref={index === 0 ? first : undefined} type="button">{emoji}</button>
        ))}
      </div>}
      {actions.map((action) => {
        const { label, icon: Icon } = items[action];
        return <button className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 ${action === 'delete' ? 'text-rose-600' : ''}`} key={action} onClick={() => onAction(action)} type="button"><Icon className="size-4" />{label}</button>;
      })}
    </div>
  );
}
