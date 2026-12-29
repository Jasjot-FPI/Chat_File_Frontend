'use client';

import { useEffect, useState } from 'react';
import { MessageSquarePlus, Search, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { formatDate, formatTime, isSameDay } from '../../utils/format';
import { Avatar, Button, EmptyState, IconButton, inputClass, SkeletonRows } from '../ui';
import type { Contact, Conversation } from './types';

export function ConversationList({ conversations, error, activeId, userId, online, typing, onSelect, onOpenContact, onRetry }: {
  conversations: Conversation[] | null;
  error: string;
  activeId: string | null;
  userId: string;
  online: ReadonlySet<string>;
  typing: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onOpenContact: (contact: Contact) => void;
  onRetry: () => void;
}) {
  const { request } = useAuth();
  const [search, setSearch] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const showContacts = browsing || search.trim() !== '';

  useEffect(() => {
    if (!showContacts) return;
    let active = true;
    const timer = setTimeout(() => {
      request<{ contacts: Contact[] }>(`/api/chat/contacts?search=${encodeURIComponent(search.trim())}`)
        .then((result) => { if (active) setContacts(result.contacts); })
        .catch(() => { if (active) setContacts([]); });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [request, search, showContacts]);

  const closeContacts = () => { setSearch(''); setBrowsing(false); };

  return (
    <section aria-label="Conversations" className="flex h-full flex-col">
      <header className="border-b border-slate-200 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-lg font-semibold">{showContacts ? 'People' : 'Chats'}</h1>
          {showContacts
            ? <IconButton icon={X} label="Back to chats" onClick={closeContacts} />
            : <IconButton icon={MessageSquarePlus} label="New chat" onClick={() => setBrowsing(true)} />}
        </div>
        <label className="relative block">
          <Search className="absolute top-2.5 left-3 size-4 text-slate-400" />
          <input aria-label="Search people" className={`${inputClass} pl-9`} onChange={(event) => setSearch(event.target.value)} placeholder="Search people" type="search" value={search} />
        </label>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {showContacts ? (
          !contacts ? <SkeletonRows /> : contacts.length === 0 ? (
            <EmptyState icon={Search} title="No one found">Only colleagues with Chat enabled appear here.</EmptyState>
          ) : (
            <ul>
              {contacts.map((contact) => (
                <li key={contact.id}>
                  <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => { onOpenContact(contact); closeContacts(); }} type="button">
                    <Avatar name={contact.displayName} online={online.has(contact.id)} />
                    <span className="min-w-0"><span className="block truncate text-sm font-medium">{contact.displayName}</span><span className="block truncate text-xs text-slate-500">{contact.email}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : error && !conversations ? (
          <div className="p-6 text-center text-sm text-rose-700" role="alert"><p>{error}</p><Button className="mt-4" onClick={onRetry} variant="secondary">Try again</Button></div>
        ) : !conversations ? <SkeletonRows /> : conversations.length === 0 ? (
          <EmptyState icon={MessageSquarePlus} title="No conversations yet">
            <Button className="mt-3" onClick={() => setBrowsing(true)}>Start a chat</Button>
          </EmptyState>
        ) : (
          <ul>
            {conversations.map(({ id, peer, lastMessage, unreadCount }) => (
              <li key={id}>
                <button aria-current={id === activeId} className={`flex w-full items-center gap-3 px-4 py-3 text-left ${id === activeId ? 'bg-indigo-50' : 'hover:bg-slate-50'}`} onClick={() => onSelect(id)} type="button">
                  <Avatar name={peer.displayName} online={online.has(peer.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{peer.displayName}</span>
                      {lastMessage && <span className="text-xs text-slate-500">{isSameDay(lastMessage.createdAt, new Date().toISOString()) ? formatTime(lastMessage.createdAt) : formatDate(lastMessage.createdAt)}</span>}
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span className={`min-w-0 flex-1 truncate text-xs ${typing.has(id) ? 'text-emerald-600' : unreadCount ? 'font-medium text-slate-900' : 'text-slate-500'}`}>
                        {typing.has(id) ? 'typing…' : lastMessage ? `${lastMessage.senderId === userId ? 'You: ' : ''}${lastMessage.body}` : 'No messages yet'}
                      </span>
                      {unreadCount > 0 && <span aria-label={`${unreadCount} unread`} className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">{unreadCount > 99 ? '99+' : unreadCount}</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
