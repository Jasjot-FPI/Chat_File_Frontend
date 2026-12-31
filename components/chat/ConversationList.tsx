'use client';

import { useState } from 'react';
import { Archive, MessageSquarePlus, Pin, Search, Users, X } from 'lucide-react';
import { Avatar, Button, EmptyState, IconButton, inputClass, SkeletonRows } from '../ui';
import { conversationName, formatMessageDate, lastMessageText, pinnedFirst, typingText } from './functions';
import type { Contact, Conversation } from './types';
import { useContacts } from './useContacts';

type Filter = 'All' | 'Groups' | 'Archived';

export function ConversationList({ conversations, error, activeId, userId, online, typing, onSelect, onOpenContact, onNewGroup, onRetry }: {
  conversations: Conversation[] | null;
  error: string;
  activeId: string | null;
  userId: string;
  online: ReadonlySet<string>;
  /** Conversation id to the id of the person typing in it. */
  typing: ReadonlyMap<string, string>;
  onSelect: (id: string) => void;
  onOpenContact: (contact: Contact) => void;
  onNewGroup: () => void;
  onRetry: () => void;
}) {
  const [search, setSearch] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const [filter, setFilter] = useState<Filter>('All');
  const showContacts = browsing || search.trim() !== '';
  const contacts = useContacts(search, showContacts);
  const groupsOnly = filter === 'Groups';
  const listed = conversations && pinnedFirst(conversations.filter((conversation) => (
    filter === 'Archived' ? conversation.archived : !conversation.archived && (!groupsOnly || conversation.group))));
  const hasArchived = conversations?.some((conversation) => conversation.archived) ?? false;
  const filters: Filter[] = hasArchived || filter === 'Archived' ? ['All', 'Groups', 'Archived'] : ['All', 'Groups'];

  const closeContacts = () => { setSearch(''); setBrowsing(false); };

  return (
    <section aria-label="Conversations" className="flex h-full flex-col">
      <header className="border-b border-slate-200 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-lg font-semibold">{showContacts ? 'People' : 'Chats'}</h1>
          {showContacts
            ? <IconButton icon={X} label="Back to chats" onClick={closeContacts} />
            : (
              <span className="flex">
                <IconButton icon={Users} label="New group" onClick={onNewGroup} />
                <IconButton icon={MessageSquarePlus} label="New chat" onClick={() => setBrowsing(true)} />
              </span>
            )}
        </div>
        <label className="relative block">
          <Search className="absolute top-2.5 left-3 size-4 text-slate-400" />
          <input aria-label="Search people" className={`${inputClass} pl-9`} onChange={(event) => setSearch(event.target.value)} placeholder="Search people" type="search" value={search} />
        </label>
        {!showContacts && (
          <div aria-label="Filter chats" className="mt-3 flex gap-2" role="group">
            {filters.map((label) => (
              <button aria-pressed={filter === label} className={`rounded-full px-3 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-indigo-600 ${filter === label ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`} key={label} onClick={() => setFilter(label)} type="button">{label}</button>
            ))}
          </div>
        )}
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
        ) : !listed ? <SkeletonRows /> : listed.length === 0 && filter === 'Archived' ? (
          <EmptyState icon={Archive} title="No archived chats" />
        ) : listed.length === 0 && groupsOnly ? (
          <EmptyState icon={Users} title="No groups yet">
            <Button className="mt-3" onClick={onNewGroup}>Create a group</Button>
          </EmptyState>
        ) : listed.length === 0 ? (
          <EmptyState icon={MessageSquarePlus} title="No conversations yet">
            <Button className="mt-3" onClick={() => setBrowsing(true)}>Start a chat</Button>
          </EmptyState>
        ) : (
          <ul>
            {listed.map((conversation) => {
              const { id, group, peer, lastMessage, unreadCount, pinned } = conversation;
              const name = conversationName(conversation);
              const typist = typing.get(id);
              return (
              <li key={id}>
                <button aria-current={id === activeId} className={`flex w-full items-center gap-3 px-4 py-3 text-left ${id === activeId ? 'bg-indigo-50' : 'hover:bg-slate-50'}`} onClick={() => onSelect(id)} type="button">
                  <Avatar icon={group ? Users : undefined} name={name} online={peer ? online.has(peer.id) : false} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
                      {lastMessage && <span className="text-xs text-slate-500">{formatMessageDate(lastMessage.createdAt)}</span>}
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span className={`min-w-0 flex-1 truncate text-xs ${typist ? 'text-emerald-600' : unreadCount ? 'font-medium text-slate-900' : 'text-slate-500'}`}>
                        {typist ? typingText(conversation, typist) : lastMessageText(conversation, userId)}
                      </span>
                      {pinned && <Pin aria-label="Pinned" className="size-3.5 shrink-0 text-slate-400" role="img" />}
                      {unreadCount > 0 && <span aria-label={`${unreadCount} unread`} className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">{unreadCount > 99 ? '99+' : unreadCount}</span>}
                    </span>
                  </span>
                </button>
              </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
