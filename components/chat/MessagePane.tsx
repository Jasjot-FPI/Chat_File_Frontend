'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, ArrowLeft, Info, Phone, Pin, PinOff, Search, Users, Video, WifiOff } from 'lucide-react';
import { apiRoutes } from '../../constants/api-routes';
import { timing } from '../../constants/app';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { errorMessage } from '../../services/api-error';
import { copyText } from '../../utils/copy-text';
import { formatDay, isSameDay } from '../../utils/format';
import type { OngoingCall } from '../calls/types';
import { Avatar, Button, IconButton, SkeletonRows } from '../ui';
import { MessageBubble } from './MessageBubble';
import { MessageComposer, type ComposerMode } from './MessageComposer';
import { DeleteMessageDialog, ForwardDialog, MessageInfoDialog } from './MessageDialogs';
import { MessageMenu, type MessageAction } from './MessageMenu';
import { MessageSearch } from './MessageSearch';
import { canEdit, conversationName, lastSeenText, typingText } from './functions';
import type { Conversation, Message } from './types';

type Popup = { type: 'menu'; message: Message; anchor: DOMRect; actions: MessageAction[] } | { type: 'delete' | 'forward' | 'info'; message: Message };

export function MessagePane({ conversation, conversations, messages, hasMore, userId, online, typing, connected, canCall, ongoingCall, onBack, onCall, onChanged, onHidden, onLoadOlder, onLoadUntil, onRetry, onSend, onSendFiles, onShowGroup, onTyping }: {
  conversation: Conversation;
  /** All chats, to forward to. */
  conversations: Conversation[];
  messages: Message[] | null;
  hasMore: boolean;
  userId: string;
  online: boolean;
  /** Id of the person who is typing. */
  typing?: string;
  connected: boolean;
  /** False during another call. */
  canCall: boolean;
  /** A call in this group that the user can join. */
  ongoingCall?: OngoingCall;
  onBack: () => void;
  onCall: (video: boolean) => void;
  /** A message was edited, deleted for everyone or got a reaction. */
  onChanged: (message: Message) => void;
  /** A message was deleted for this user only. */
  onHidden: (messageId: string) => void;
  onLoadOlder: () => Promise<void>;
  /** Loads older messages until this one is there. False when it cannot be found. */
  onLoadUntil: (messageId: string) => Promise<boolean>;
  onRetry: (message: Message) => void;
  onSend: (body: string, replyTo?: Message) => void;
  onSendFiles: (files: File[], replyTo?: Message) => void;
  onShowGroup: () => void;
  onTyping: (isTyping: boolean) => void;
}) {
  const { group, peer } = conversation;
  const name = conversationName(conversation);
  const { request } = useAuth();
  const notify = useToast();
  const [mode, setMode] = useState<ComposerMode | null>(null);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const closePopup = useCallback(() => setPopup(null), []);
  /** The menu does not move with the messages. */
  const closePopupMenu = () => { if (popup?.type === 'menu') setPopup(null); };
  const [loadingOlder, setLoadingOlder] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  /** What was just sent is at the bottom. */
  function send(work: () => void) {
    work();
    scroller.current?.scrollTo({ top: 0 });
  }

  useEffect(() => {
    if (!highlighted) return;
    document.getElementById(`message-${highlighted}`)?.scrollIntoView({ block: 'center' });
    const timer = setTimeout(() => setHighlighted(null), timing.messageHighlight);
    return () => clearTimeout(timer);
  }, [highlighted]);

  async function showMessage(id: string) {
    if (await onLoadUntil(id)) setHighlighted(id);
    else notify('error', 'This message is no longer available.');
  }

  /** Runs a change on the server. Returns undefined when it failed. */
  async function change<T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, data?: object): Promise<{ result: T } | undefined> {
    setBusy(true);
    try {
      return { result: await request<T>(path, { method, data }) };
    } catch (cause) {
      notify('error', errorMessage(cause, 'The change could not be saved.'));
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  async function react(message: Message, emoji: string | null) {
    setPopup(null);
    const done = await change<{ message: Message }>('PUT', apiRoutes.chat.reaction(conversation.id, message.id), { emoji });
    if (done) onChanged(done.result.message);
  }

  async function edit(message: Message, body: string) {
    setMode(null);
    if (body === message.body) return;
    const done = await change<{ message: Message }>('PATCH', apiRoutes.chat.message(conversation.id, message.id), { body });
    if (done) onChanged(done.result.message);
  }

  async function remove(message: Message, scope: 'me' | 'everyone') {
    const done = await change('DELETE', apiRoutes.chat.message(conversation.id, message.id, scope));
    setPopup(null);
    if (!done) return;
    if (mode?.message.id === message.id) setMode(null);
    if (scope === 'me') onHidden(message.id);
    else onChanged({ ...message, body: '', attachment: null, reactions: [], deletedAt: new Date().toISOString() });
  }

  async function forward(message: Message, conversationIds: string[]) {
    const done = await change<{ sent: number; failed: number }>('POST', apiRoutes.chat.forward(conversation.id, message.id), { conversationIds });
    if (!done) return;
    setPopup(null);
    if (done.result.failed > 0) notify('error', `Could not forward to ${done.result.failed} of ${conversationIds.length} chats.`);
    else notify('success', 'Message forwarded.');
  }

  function openMenu(message: Message, anchor: DOMRect) {
    const actions: MessageAction[] = message.deletedAt ? ['delete'] : ['reply'];
    if (!message.deletedAt) {
      if (message.body) actions.push('copy');
      if (canEdit(message, userId)) actions.push('edit');
      actions.push('forward');
      if (group && message.senderId === userId) actions.push('info');
      actions.push('delete');
    }
    setPopup({ type: 'menu', message, anchor, actions });
  }

  function runAction(message: Message, action: MessageAction) {
    setPopup(null);
    if (action === 'reply' || action === 'edit') setMode({ type: action, message });
    else if (action === 'copy') void copyText(message.body).then((copied) => notify(copied ? 'success' : 'error', copied ? 'Message copied.' : 'Could not copy the message.'));
    else setPopup({ type: action, message });
  }

  const isGroupAdmin = group?.members.some((member) => member.id === userId && member.isAdmin) ?? false;
  const canWrite = group !== null || peer.available;
  const setting = (data: { pinned?: boolean; archived?: boolean }) => change('PATCH', apiRoutes.chat.conversation(conversation.id), data);

  async function loadOlder() {
    setLoadingOlder(true);
    await onLoadOlder();
    setLoadingOlder(false);
  }

  return (
    <section aria-label={`Chat with ${name}`} className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b border-slate-200 px-2 py-3 sm:gap-3 sm:px-4">
        <span className="md:hidden"><IconButton icon={ArrowLeft} label="Back to chats" onClick={onBack} /></span>
        <Avatar icon={group ? Users : undefined} name={name} online={online} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{name}</h2>
          <p className="truncate text-xs text-slate-500">
            {typing ? <span className="text-emerald-600">{typingText(conversation, typing)}</span>
              : group ? group.members.map((member) => (member.id === userId ? 'You' : member.displayName)).join(', ')
                : online ? 'Online' : lastSeenText(peer.lastSeenAt)}
          </p>
        </div>
        <div className="flex">
        {canWrite && (
          <>
            <IconButton disabled={!canCall} icon={Phone} label="Voice call" onClick={() => onCall(false)} />
            <IconButton disabled={!canCall} icon={Video} label="Video call" onClick={() => onCall(true)} />
          </>
        )}
        <IconButton aria-pressed={searching} icon={Search} label="Search in chat" onClick={() => setSearching(!searching)} />
        <IconButton disabled={busy} icon={conversation.pinned ? PinOff : Pin} label={conversation.pinned ? 'Unpin chat' : 'Pin chat'} onClick={() => setting({ pinned: !conversation.pinned })} />
        <IconButton disabled={busy} icon={conversation.archived ? ArchiveRestore : Archive} label={conversation.archived ? 'Unarchive chat' : 'Archive chat'} onClick={() => setting({ archived: !conversation.archived })} />
        {group && <IconButton icon={Info} label="Group info" onClick={onShowGroup} />}
        </div>
      </header>
      {!connected && <p className="flex items-center justify-center gap-2 bg-amber-50 px-4 py-2 text-xs text-amber-800" role="status"><WifiOff className="size-4" />Reconnecting…</p>}

      {ongoingCall && (
        <div className="flex items-center gap-3 bg-emerald-50 px-4 py-2 text-sm text-emerald-900" role="status">
          {ongoingCall.video ? <Video className="size-4" /> : <Phone className="size-4" />}
          <span className="min-w-0 flex-1 truncate">Group {ongoingCall.video ? 'video' : 'voice'} call · {ongoingCall.count} {ongoingCall.count === 1 ? 'person' : 'people'}</span>
          <Button disabled={!canCall} onClick={() => onCall(ongoingCall.video)}>Join</Button>
        </div>
      )}

      {searching && <MessageSearch conversationId={conversation.id} onClose={() => setSearching(false)} onSelect={showMessage} userId={userId} />}

      {/* Reversed column: the view stays at the newest message and does not jump when older ones load. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto bg-slate-50 px-4 py-4" onScroll={closePopupMenu} ref={scroller}>
        {!messages ? <SkeletonRows /> : messages.length === 0 ? (
          <p className="m-auto text-sm text-slate-500">Say hello to {name}.</p>
        ) : (
          <ol className="space-y-1.5">
            {hasMore && <li className="pb-3 text-center"><Button disabled={loadingOlder} onClick={loadOlder} variant="secondary">{loadingOlder ? 'Loading…' : 'Load older messages'}</Button></li>}
            {messages.map((message, index) => {
              const newDay = index === 0 || !isSameDay(messages[index - 1].createdAt, message.createdAt);
              const mine = message.senderId === userId;
              const showSender = group && !mine && (newDay || messages[index - 1].senderId !== message.senderId);
              return (
              <li id={`message-${message.id}`} key={message.clientId ?? message.id}>
                {newDay && (
                  <p className="py-3 text-center text-xs font-medium text-slate-500">{formatDay(message.createdAt)}</p>
                )}
                <MessageBubble conversation={conversation} highlighted={highlighted === message.id} message={message} onMenu={(anchor) => openMenu(message, anchor)} onReact={(emoji) => react(message, emoji)} onRetry={() => onRetry(message)} onShowQuoted={showMessage} senderName={showSender ? message.sender?.displayName : undefined} userId={userId} />
              </li>
              );
            })}
          </ol>
        )}
      </div>

      {canWrite ? (
        <MessageComposer
          key={mode?.type === 'edit' ? mode.message.id : 'new'}
          mode={mode}
          onCancelMode={() => setMode(null)}
          onSend={(body) => {
            if (mode?.type === 'edit') void edit(mode.message, body);
            else { send(() => onSend(body, mode?.message)); setMode(null); }
          }}
          onSendFiles={(files, isReply) => { send(() => onSendFiles(files, isReply ? mode?.message : undefined)); setMode(null); }}
          onTyping={onTyping}
          ready={messages !== null}
          userId={userId}
        />
      ) : (
        <p className="border-t border-slate-200 p-4 text-center text-sm text-slate-500">{name} can’t receive messages right now.</p>
      )}

      {popup?.type === 'menu' && <MessageMenu actions={canWrite ? popup.actions : popup.actions.filter((action) => action !== 'reply' && action !== 'edit')} anchor={popup.anchor} canReact={!popup.message.deletedAt} message={popup.message} onAction={(action) => runAction(popup.message, action)} onClose={closePopup} onReact={(emoji) => react(popup.message, emoji)} userId={userId} />}
      {popup?.type === 'delete' && <DeleteMessageDialog busy={busy} forEveryone={!popup.message.deletedAt && (popup.message.senderId === userId || isGroupAdmin)} onClose={closePopup} onDelete={(scope) => remove(popup.message, scope)} />}
      {popup?.type === 'forward' && <ForwardDialog busy={busy} conversations={conversations} onClose={closePopup} onForward={(ids) => forward(popup.message, ids)} />}
      {popup?.type === 'info' && group && <MessageInfoDialog group={group} message={popup.message} onClose={closePopup} />}
    </section>
  );
}
