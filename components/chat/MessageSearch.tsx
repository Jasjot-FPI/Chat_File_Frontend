'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { apiRoutes } from '../../constants/api-routes';
import { limits, timing } from '../../constants/app';
import { useAuth } from '../../contexts/AuthContext';
import { IconButton, inputClass } from '../ui';
import { attachmentText, formatMessageDate } from './functions';
import type { Message } from './types';

/** Searches this chat on the server, so messages that are not loaded yet are found too. */
export function MessageSearch({ conversationId, userId, onSelect, onClose }: {
  conversationId: string; userId: string; onSelect: (messageId: string) => void; onClose: () => void;
}) {
  const { request } = useAuth();
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<{ query: string; messages: Message[]; failed?: boolean } | null>(null);
  const query = search.trim();

  useEffect(() => {
    if (!query) return;
    let active = true;
    const timer = setTimeout(() => {
      request<{ messages: Message[] }>(apiRoutes.chat.search(conversationId, query))
        .then(({ messages }) => { if (active) setResult({ query, messages }); })
        .catch(() => { if (active) setResult({ query, messages: [], failed: true }); });
    }, timing.searchDelay);
    return () => { active = false; clearTimeout(timer); };
  }, [conversationId, query, request]);

  return (
    <div className="border-b border-slate-200 p-3">
      <div className="flex items-center gap-2">
        <input aria-label="Search messages" autoFocus className={inputClass} maxLength={limits.fileSearchLength} onChange={(event) => setSearch(event.target.value)} placeholder="Search messages" type="search" value={search} />
        <IconButton icon={X} label="Close search" onClick={onClose} />
      </div>
      {query && result && (
        result.messages.length === 0
          ? <p className="p-3 text-sm text-slate-500">{result.failed ? 'Could not search.' : 'No messages found.'}</p>
          : (
            <ul aria-label="Found messages" className="mt-2 max-h-60 overflow-y-auto">
              {result.messages.map((message) => (
                <li key={message.id}>
                  <button className="flex w-full items-baseline gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100" onClick={() => onSelect(message.id)} type="button">
                    <span className="shrink-0 font-medium">{message.senderId === userId ? 'You' : message.sender?.displayName}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-600">{message.attachment ? attachmentText(message.attachment.name) : message.body}</span>
                    <span className="shrink-0 text-xs text-slate-500">{formatMessageDate(message.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )
      )}
    </div>
  );
}
