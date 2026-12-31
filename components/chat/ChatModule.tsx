'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { MessageSquare } from 'lucide-react';
import { apiRoutes } from '../../constants/api-routes';
import { errorCodes, socketEvents, socketNamespaces, timing } from '../../constants/app';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { ApiError, errorMessage } from '../../services/api-error';
import { createUuid } from '../../utils/format';
import { useCalls } from '../calls/CallProvider';
import { EmptyState } from '../ui';
import { ConversationList } from './ConversationList';
import { CreateGroupDialog, GroupInfoDialog } from './GroupDialogs';
import { MessagePane } from './MessagePane';
import { applyLastSeen, applyMessageUpdate, applyReceipt, conversationName, mergeConversations, mergeMessages, quoteOf, withMember } from './functions';
import type { Contact, Conversation, Message, Receipt, SocketReply } from './types';

export function ChatModule() {
  const { user, request, openSocket } = useAuth();
  const notify = useToast();
  const { inCall, ongoing, startCall } = useCalls();
  const userId = user?.id ?? '';

  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [history, setHistory] = useState<{ conversationId: string; messages: Message[]; hasMore: boolean } | null>(null);
  const [online, setOnline] = useState<ReadonlySet<string>>(new Set());
  const [typing, setTyping] = useState<ReadonlyMap<string, string>>(new Map());
  const [dialog, setDialog] = useState<'new-group' | 'group-info' | null>(null);
  const [connected, setConnected] = useState(false);
  const [connections, setConnections] = useState(0);
  const [focused, setFocused] = useState(true);
  const socketRef = useRef<Socket | null>(null);
  const latestLoad = useRef(0);

  const active = conversations?.find((conversation) => conversation.id === activeId) ?? null;
  // Null as soon as the conversation is no longer listed, such as after being removed from a group.
  const openId = active?.id ?? null;
  const activeHistory = history?.conversationId === openId ? history : null;

  const loadConversations = useCallback(async () => {
    const load = ++latestLoad.current;
    try {
      const result = await request<{ conversations: Conversation[] }>(apiRoutes.chat.conversations);
      if (load !== latestLoad.current) return; // A newer reload has started; its answer wins.
      setConversations((current) => mergeConversations(current, result.conversations));
      setLoadError('');
      for (const { id, unreadCount, lastMessage } of result.conversations) {
        if (unreadCount > 0 && lastMessage) socketRef.current?.emit(socketEvents.messageDelivered, { conversationId: id, messageId: lastMessage.id });
      }
    } catch (cause) {
      setLoadError(errorMessage(cause, 'Could not load your conversations.'));
    }
  }, [request]);

  const changeMessage = useCallback((message: Message) => setHistory((current) => (current?.conversationId === message.conversationId
    ? { ...current, messages: applyMessageUpdate(current.messages, message) }
    : current)), []);

  // One socket for the lifetime of the module. Each (re)connect reloads data, which recovers anything missed.
  useEffect(() => {
    const socket = openSocket(socketNamespaces.chat);
    socketRef.current = socket;
    const typists = new Map<string, string>();
    const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

    /** Each conversation shows the person who started typing last. */
    const setPeerTyping = (conversationId: string, typistId: string, isTyping: boolean) => {
      if (!isTyping && typists.get(conversationId) !== typistId) return;
      clearTimeout(typingTimers.get(conversationId));
      if (isTyping) {
        typists.set(conversationId, typistId);
        typingTimers.set(conversationId, setTimeout(() => setPeerTyping(conversationId, typistId, false), timing.peerTypingTimeout));
      } else typists.delete(conversationId);
      setTyping(new Map(typists));
    };

    socket.on('connect', () => {
      setConnected(true);
      setConnections((count) => count + 1);
      void loadConversations();
    });
    socket.on('disconnect', () => { setConnected(false); typists.clear(); setTyping(new Map()); });
    socket.on(socketEvents.presenceSnapshot, (event: { userIds: string[] }) => setOnline(new Set(event.userIds)));
    socket.on(socketEvents.presence, (event: { userId: string; online: boolean; lastSeenAt?: string }) => {
      setOnline((current) => withMember(current, event.userId, event.online));
      const { lastSeenAt } = event;
      if (lastSeenAt) setConversations((current) => current?.map((item) => applyLastSeen(item, event.userId, lastSeenAt)) ?? null);
    });
    socket.on(socketEvents.messageUpdated, ({ message }: { message: Message }) => {
      changeMessage(message);
      void loadConversations();
    });
    socket.on(socketEvents.typing, (event: { conversationId: string; userId: string; isTyping: boolean }) => setPeerTyping(event.conversationId, event.userId, event.isTyping));
    socket.on(socketEvents.conversationUpdated, () => void loadConversations());
    socket.on(socketEvents.messageNew, ({ message }: { message: Message }) => {
      const incoming = message.senderId !== userId;
      if (incoming) {
        setPeerTyping(message.conversationId, message.senderId, false);
        socket.emit(socketEvents.messageDelivered, { conversationId: message.conversationId, messageId: message.id });
      }
      setHistory((current) => (current?.conversationId === message.conversationId
        ? { ...current, messages: mergeMessages(current.messages, [message]) }
        : current));
      // Reloading keeps order, unread totals and brand-new conversations correct with one code path.
      void loadConversations();
    });
    socket.on(socketEvents.conversationReceipt, (receipt: Receipt) => setConversations((current) => (
      current?.map((conversation) => applyReceipt(conversation, receipt, userId)) ?? null)));

    return () => {
      typingTimers.forEach((timer) => clearTimeout(timer));
      socket.off();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [changeMessage, loadConversations, openSocket, userId]);

  useEffect(() => {
    const update = () => setFocused(document.visibilityState === 'visible' && document.hasFocus());
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (!openId || connections === 0) return;
    let current = true;
    request<{ messages: Message[]; hasMore: boolean }>(apiRoutes.chat.messages(openId))
      .then((page) => {
        if (!current) return;
        setHistory((previous) => {
          const unsent = previous?.conversationId === openId ? previous.messages.filter((message) => message.state) : [];
          return { conversationId: openId, messages: mergeMessages(unsent, page.messages), hasMore: page.hasMore };
        });
      })
      .catch((cause) => { if (current) notify('error', errorMessage(cause, 'Could not load messages.')); });
    return () => { current = false; };
  }, [openId, connections, notify, request]);

  // Mark as read only while the conversation is really on screen.
  const lastIncomingId = activeHistory?.messages.findLast((message) => message.senderId !== userId)?.id;
  useEffect(() => {
    if (!openId || !lastIncomingId || !focused || !connected) return;
    socketRef.current?.emit(socketEvents.conversationRead, { conversationId: openId, messageId: lastIncomingId });
  }, [openId, connected, focused, lastIncomingId]);

  function openConversation(conversation: Conversation) {
    setConversations((current) => [conversation, ...(current ?? []).filter((item) => item.id !== conversation.id)]);
    setActiveId(conversation.id);
  }

  async function openContact(contact: Contact) {
    try {
      const { conversation } = await request<{ conversation: Conversation }>(apiRoutes.chat.conversations, { method: 'POST', data: { userId: contact.id } });
      openConversation(conversation);
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not open the conversation.'));
    }
  }

  async function loadOlder() {
    if (!activeHistory) return;
    const { conversationId, messages } = activeHistory;
    try {
      const page = await request<{ messages: Message[]; hasMore: boolean }>(apiRoutes.chat.messages(conversationId, messages[0].id));
      setHistory((current) => (current?.conversationId === conversationId
        ? { conversationId, messages: mergeMessages(current.messages, page.messages), hasMore: page.hasMore }
        : current));
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not load older messages.'));
    }
  }

  async function loadUntil(messageId: string): Promise<boolean> {
    if (!activeHistory) return false;
    const { conversationId } = activeHistory;
    let { messages, hasMore } = activeHistory;
    try {
      while (!messages.some((message) => message.id === messageId)) {
        if (!hasMore) return false;
        const page = await request<{ messages: Message[]; hasMore: boolean }>(apiRoutes.chat.messages(conversationId, messages[0].id, '100'));
        messages = mergeMessages(messages, page.messages);
        hasMore = page.hasMore && page.messages.length > 0;
        setHistory((current) => (current?.conversationId === conversationId
          ? { conversationId, messages: mergeMessages(current.messages, page.messages), hasMore: page.hasMore }
          : current));
      }
      return true;
    } catch {
      return false;
    }
  }

  async function deliver({ conversationId, body, clientId, file, replyTo }: Message & { clientId: string }): Promise<Message> {
    if (file) {
      const data = new FormData();
      data.append('file', file);
      return (await request<{ message: Message }>(apiRoutes.chat.sendFile(conversationId, clientId, replyTo?.id), { method: 'POST', data })).message;
    }
    const socket = socketRef.current;
    if (!socket) throw new Error('Not connected.');
    const reply = await socket.timeout(timing.messageAckTimeout).emitWithAck(socketEvents.messageSend, { conversationId, body, clientId, replyToId: replyTo?.id }) as SocketReply<{ message: Message }>;
    if (!reply.ok) throw new ApiError(0, reply.error.code, reply.error.message);
    return reply.message;
  }

  /** Shows the message at once and replaces it when the server confirms it. A retry keeps the clientId, so nothing is stored twice. */
  async function sendMessage(draft: Pick<Message, 'conversationId' | 'body' | 'attachment' | 'file' | 'replyTo'>, clientId = createUuid()) {
    const put = (message: Message) => setHistory((current) => (current?.conversationId === message.conversationId
      ? { ...current, messages: mergeMessages(current.messages, [message]) }
      : current));
    const local = { ...draft, id: clientId, clientId, senderId: userId, createdAt: new Date().toISOString(), state: 'sending' as const };
    put(local);
    try {
      put(await deliver(local));
    } catch (cause) {
      put({ ...local, state: 'failed' });
      notify('error', errorMessage(cause, 'Message not sent. Check your connection and retry.'));
      if (cause instanceof ApiError && cause.code === errorCodes.peerUnavailable) void loadConversations();
    }
  }

  /** Every file becomes a message of its own. They are sent one after the other. */
  async function sendFiles(conversationId: string, files: File[], replyTo?: Message) {
    for (const [index, file] of files.entries()) {
      await sendMessage({ conversationId, body: '', replyTo: index === 0 && replyTo ? quoteOf(replyTo) : null, attachment: { name: file.name, mimeType: file.type, sizeBytes: file.size }, file });
    }
  }

  return (
    <div className="flex h-full bg-white">
      <div className={`w-full shrink-0 border-r border-slate-200 md:block md:w-80 ${active ? 'hidden' : ''}`}>
        <ConversationList activeId={openId} conversations={conversations} error={loadError} onNewGroup={() => setDialog('new-group')} onOpenContact={openContact} onRetry={loadConversations} onSelect={setActiveId} online={online} typing={typing} userId={userId} />
      </div>
      <div className={`min-w-0 flex-1 md:block ${active ? '' : 'hidden'}`}>
        {active ? (
          <MessagePane
            canCall={connected && !inCall}
            connected={connected}
            conversation={active}
            conversations={conversations ?? []}
            hasMore={activeHistory?.hasMore ?? false}
            key={active.id}
            messages={activeHistory?.messages ?? null}
            onBack={() => setActiveId(null)}
            onCall={(video) => startCall({ conversationId: active.id, name: conversationName(active), isGroup: active.group !== null, video: ongoing.get(active.id)?.video ?? video })}
            onChanged={changeMessage}
            onHidden={(messageId) => setHistory((current) => current && { ...current, messages: current.messages.filter((message) => message.id !== messageId) })}
            onLoadOlder={loadOlder}
            onLoadUntil={loadUntil}
            onRetry={({ conversationId, body, attachment, file, replyTo, clientId }) => sendMessage({ conversationId, body, attachment, file, replyTo }, clientId ?? undefined)}
            onSend={(body, replyTo) => sendMessage({ conversationId: active.id, body, replyTo: replyTo && quoteOf(replyTo) })}
            onSendFiles={(files, replyTo) => sendFiles(active.id, files, replyTo)}
            onShowGroup={() => setDialog('group-info')}
            onTyping={(isTyping) => { if (connected) socketRef.current?.emit(socketEvents.typing, { conversationId: active.id, isTyping }); }}
            ongoingCall={inCall ? undefined : ongoing.get(active.id)}
            online={active.peer ? online.has(active.peer.id) : false}
            typing={typing.get(active.id)}
            userId={userId}
          />
        ) : (
          <div className="grid h-full place-items-center bg-slate-50">
            <EmptyState icon={MessageSquare} title="Select a conversation">Choose a chat on the left, or search for a colleague to start a new one.</EmptyState>
          </div>
        )}
      </div>
      {dialog === 'new-group' && <CreateGroupDialog onClose={() => setDialog(null)} onCreated={openConversation} />}
      {dialog === 'group-info' && active?.group && <GroupInfoDialog group={active.group} groupId={active.id} key={active.id} onClose={() => setDialog(null)} userId={userId} />}
    </div>
  );
}
