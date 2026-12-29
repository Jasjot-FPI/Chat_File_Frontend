'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, CheckCheck, CircleAlert, Clock, SendHorizontal, WifiOff } from 'lucide-react';
import { formatDay, formatTime, isSameDay } from '../../utils/format';
import { Avatar, Button, IconButton, inputClass, SkeletonRows } from '../ui';
import type { Conversation, Message } from './types';

const typingIntervalMs = 2500;

export function MessagePane({ conversation, messages, hasMore, userId, online, typing, connected, onBack, onLoadOlder, onSend, onTyping }: {
  conversation: Conversation;
  messages: Message[] | null;
  hasMore: boolean;
  userId: string;
  online: boolean;
  typing: boolean;
  connected: boolean;
  onBack: () => void;
  onLoadOlder: () => Promise<void>;
  onSend: (body: string, clientId?: string) => void;
  onTyping: (isTyping: boolean) => void;
}) {
  const { peer } = conversation;
  const [draft, setDraft] = useState('');
  const [loadingOlder, setLoadingOlder] = useState(false);
  const lastTypingAt = useRef(0);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => () => clearTimeout(idleTimer.current), []);

  function stopTyping() {
    clearTimeout(idleTimer.current);
    if (lastTypingAt.current) onTyping(false);
    lastTypingAt.current = 0;
  }

  function changeDraft(value: string) {
    setDraft(value);
    if (!value.trim()) {
      stopTyping();
      return;
    }
    if (Date.now() - lastTypingAt.current > typingIntervalMs) {
      lastTypingAt.current = Date.now();
      onTyping(true);
    }
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(stopTyping, typingIntervalMs);
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const body = draft.trim();
    if (!body || !messages) return;
    stopTyping();
    setDraft('');
    onSend(body);
    scroller.current?.scrollTo({ top: 0 });
  }

  async function loadOlder() {
    setLoadingOlder(true);
    await onLoadOlder();
    setLoadingOlder(false);
  }

  return (
    <section aria-label={`Chat with ${peer.displayName}`} className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <span className="md:hidden"><IconButton icon={ArrowLeft} label="Back to chats" onClick={onBack} /></span>
        <Avatar name={peer.displayName} online={online} />
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{peer.displayName}</h2>
          <p className="text-xs text-slate-500">{typing ? <span className="text-emerald-600">typing…</span> : online ? 'Online' : 'Offline'}</p>
        </div>
      </header>
      {!connected && <p className="flex items-center justify-center gap-2 bg-amber-50 px-4 py-2 text-xs text-amber-800" role="status"><WifiOff className="size-4" />Reconnecting…</p>}

      {/* Reversed column: the view stays at the newest message and does not jump when older ones load. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto bg-slate-50 px-4 py-4" ref={scroller}>
        {!messages ? <SkeletonRows /> : messages.length === 0 ? (
          <p className="m-auto text-sm text-slate-500">Say hello to {peer.displayName}.</p>
        ) : (
          <ol className="space-y-1.5">
            {hasMore && <li className="pb-3 text-center"><Button disabled={loadingOlder} onClick={loadOlder} variant="secondary">{loadingOlder ? 'Loading…' : 'Load older messages'}</Button></li>}
            {messages.map((message, index) => (
              <li key={message.clientId ?? message.id}>
                {(index === 0 || !isSameDay(messages[index - 1].createdAt, message.createdAt)) && (
                  <p className="py-3 text-center text-xs font-medium text-slate-500">{formatDay(message.createdAt)}</p>
                )}
                <Bubble conversation={conversation} message={message} mine={message.senderId === userId} onRetry={() => onSend(message.body, message.clientId ?? undefined)} />
              </li>
            ))}
          </ol>
        )}
      </div>

      {peer.available ? (
        <form className="flex items-end gap-2 border-t border-slate-200 p-3" onSubmit={submit}>
          <textarea
            aria-label="Message"
            className={`max-h-36 min-h-10 resize-none field-sizing-content ${inputClass}`}
            maxLength={4000}
            onChange={(event) => changeDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); } }}
            placeholder="Type a message"
            rows={1}
            value={draft}
          />
          <Button aria-label="Send" className="h-10" disabled={!draft.trim() || !messages} type="submit"><SendHorizontal className="size-4" /></Button>
        </form>
      ) : (
        <p className="border-t border-slate-200 p-4 text-center text-sm text-slate-500">{peer.displayName} can’t receive messages right now.</p>
      )}
    </section>
  );
}

function Bubble({ message, mine, conversation, onRetry }: { message: Message; mine: boolean; conversation: Conversation; onRetry: () => void }) {
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${mine ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white'}`}>
        <p className="break-words whitespace-pre-wrap">{message.body}</p>
        <p className={`mt-1 flex items-center justify-end gap-1 text-[0.6875rem] ${mine ? 'text-indigo-100' : 'text-slate-500'}`}>
          {message.state === 'failed'
            ? <button className="flex items-center gap-1 font-semibold underline" onClick={onRetry} type="button"><CircleAlert className="size-3.5" />Not sent. Retry</button>
            : <>{formatTime(message.createdAt)}{mine && <Status conversation={conversation} message={message} />}</>}
        </p>
      </div>
    </div>
  );
}

function Status({ message, conversation }: { message: Message; conversation: Conversation }) {
  if (message.state) return <Clock aria-label="Sending" className="size-3.5" role="img" />;
  if (conversation.peerReadAt && conversation.peerReadAt >= message.createdAt) return <CheckCheck aria-label="Read" className="size-3.5 text-sky-300" role="img" />;
  if (conversation.peerDeliveredAt && conversation.peerDeliveredAt >= message.createdAt) return <CheckCheck aria-label="Delivered" className="size-3.5" role="img" />;
  return <Check aria-label="Sent" className="size-3.5" role="img" />;
}
