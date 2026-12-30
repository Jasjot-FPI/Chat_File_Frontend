'use client';

import { Ban, Check, CheckCheck, ChevronDown, CircleAlert, Clock, Forward } from 'lucide-react';
import { formatTime } from '../../utils/format';
import { MessageFile } from './MessageFile';
import { attachmentText, countReactions, deletedText, messageStatus, splitLinks } from './functions';
import type { Conversation, Message, QuotedMessage } from './types';

export function MessageBubble({ message, userId, senderName, conversation, highlighted, onRetry, onMenu, onShowQuoted, onReact }: {
  message: Message;
  userId: string;
  senderName?: string;
  conversation: Conversation;
  highlighted: boolean;
  onRetry: () => void;
  onMenu: (anchor: DOMRect) => void;
  onShowQuoted: (id: string) => void;
  onReact: (emoji: string | null) => void;
}) {
  const mine = message.senderId === userId;
  const { deletedAt, attachment, replyTo } = message;
  const reactions = countReactions(message.reactions, userId);
  return (
    <div className={`flex flex-col rounded-2xl transition-colors duration-500 ${mine ? 'items-end' : 'items-start'} ${highlighted ? 'bg-amber-100' : ''}`}>
      <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${mine ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white'}`}>
        {senderName && <p className="mb-0.5 text-xs font-semibold text-indigo-700">{senderName}</p>}
        {deletedAt ? <p className="flex items-center gap-1.5 italic opacity-80"><Ban className="size-3.5" />{deletedText(mine)}</p> : (
          <>
            {message.isForwarded && <p className="mb-0.5 flex items-center gap-1 text-xs italic opacity-80"><Forward className="size-3" />Forwarded</p>}
            {replyTo && (
              <button aria-label="Show the original message" className={`mb-1 block w-full rounded-lg border-l-4 px-2 py-1 text-left ${mine ? 'border-indigo-200 bg-indigo-500' : 'border-indigo-500 bg-slate-100'}`} onClick={() => onShowQuoted(replyTo.id)} type="button">
                <QuoteText quoted={replyTo} userId={userId} />
              </button>
            )}
            {attachment && <MessageFile file={attachment} message={message} mine={mine} />}
            {message.body && <p className="break-words whitespace-pre-wrap">{splitLinks(message.body).map(({ text, href }, index) => (href ? <a className="underline" href={href} key={index} rel="noopener noreferrer" target="_blank">{text}</a> : text))}</p>}
          </>
        )}
        <div className={`mt-1 flex items-center justify-end gap-1 text-[0.6875rem] ${mine ? 'text-indigo-100' : 'text-slate-500'}`}>
          {message.state === 'failed'
            ? <button className="flex items-center gap-1 font-semibold underline" onClick={onRetry} type="button"><CircleAlert className="size-3.5" />Not sent. Retry</button>
            : <>{message.editedAt && !deletedAt && 'Edited'} {formatTime(message.createdAt)}{mine && !deletedAt && <Status conversation={conversation} message={message} />}</>}
          {!message.state && <button aria-label="Message options" className={`-mr-1.5 rounded p-0.5 focus-visible:outline-2 ${mine ? 'hover:bg-indigo-500' : 'hover:bg-slate-100'}`} onClick={(event) => onMenu(event.currentTarget.getBoundingClientRect())} type="button"><ChevronDown className="size-4" /></button>}
        </div>
      </div>
      {reactions.length > 0 && (
        <div className="z-1 -mt-1.5 flex gap-1 px-2">
          {reactions.map(({ emoji, count, names, mine: own }) => (
            <button aria-label={`${emoji} ${names}`} aria-pressed={own} className={`rounded-full border px-1.5 text-sm shadow-sm ${own ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-white'}`} key={emoji} onClick={() => onReact(own ? null : emoji)} title={names} type="button">{emoji}{count > 1 && <span className="ml-1 text-xs text-slate-600">{count}</span>}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function QuoteText({ quoted, userId }: { quoted: QuotedMessage; userId: string }) {
  const mine = quoted.senderId === userId;
  return (
    <>
      <span className="block truncate text-xs font-semibold">{mine ? 'You' : quoted.sender?.displayName}</span>
      <span className="line-clamp-2 text-xs break-words opacity-90">{quoted.deletedAt ? deletedText(mine) : quoted.attachment ? attachmentText(quoted.attachment.name) : quoted.body}</span>
    </>
  );
}

const statusIcons = { Sending: Clock, Sent: Check, Delivered: CheckCheck, Read: CheckCheck };

function Status({ message, conversation }: { message: Message; conversation: Conversation }) {
  const status = messageStatus(message, conversation);
  const Icon = statusIcons[status];
  return <Icon aria-label={status} className={`size-3.5 ${status === 'Read' ? 'text-sky-300' : ''}`} role="img" />;
}
