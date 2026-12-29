'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { MessageSquare } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { errorMessage } from '../../services/api';
import { createUuid } from '../../utils/format';
import { EmptyState } from '../ui';
import { ConversationList } from './ConversationList';
import { MessagePane } from './MessagePane';
import { mergeMessages, type Contact, type Conversation, type Message, type Receipt, type SocketReply } from './types';

const ackTimeoutMs = 10_000;

export function ChatModule() {
  const { user, request, openSocket } = useAuth();
  const notify = useToast();
  const userId = user?.id ?? '';

  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [history, setHistory] = useState<{ conversationId: string; messages: Message[]; hasMore: boolean } | null>(null);
  const [online, setOnline] = useState<ReadonlySet<string>>(new Set());
  const [typing, setTyping] = useState<ReadonlySet<string>>(new Set());
  const [connected, setConnected] = useState(false);
  const [connections, setConnections] = useState(0);
  const [focused, setFocused] = useState(true);
  const socketRef = useRef<Socket | null>(null);
  const latestLoad = useRef(0);

  const active = conversations?.find((conversation) => conversation.id === activeId) ?? null;
  const activeHistory = history?.conversationId === activeId ? history : null;

  const loadConversations = useCallback(async () => {
    const load = ++latestLoad.current;
    try {
      const result = await request<{ conversations: Conversation[] }>('/api/chat/conversations');
      if (load !== latestLoad.current) return; // A newer reload has started; its answer wins.
      setConversations((current) => {
        const known = new Set(result.conversations.map((conversation) => conversation.id));
        // A chat that was just opened has no messages yet, so the server does not list it.
        const fresh = current?.filter((conversation) => !conversation.lastMessage && !known.has(conversation.id)) ?? [];
        return [...fresh, ...result.conversations];
      });
      setLoadError('');
      for (const { id, unreadCount, lastMessage } of result.conversations) {
        if (unreadCount > 0 && lastMessage) socketRef.current?.emit('message:delivered', { conversationId: id, messageId: lastMessage.id });
      }
    } catch (cause) {
      setLoadError(errorMessage(cause, 'Could not load your conversations.'));
    }
  }, [request]);

  // One socket for the lifetime of the module. Each (re)connect reloads data, which recovers anything missed.
  useEffect(() => {
    const socket = openSocket('/chat');
    socketRef.current = socket;
    const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

    const setPeerTyping = (conversationId: string, isTyping: boolean) => {
      clearTimeout(typingTimers.get(conversationId));
      if (isTyping) typingTimers.set(conversationId, setTimeout(() => setPeerTyping(conversationId, false), 5000));
      setTyping((current) => {
        const next = new Set(current);
        if (isTyping) next.add(conversationId);
        else next.delete(conversationId);
        return next;
      });
    };

    socket.on('connect', () => {
      setConnected(true);
      setConnections((count) => count + 1);
      void loadConversations();
    });
    socket.on('disconnect', () => { setConnected(false); setTyping(new Set()); });
    socket.on('presence:snapshot', (event: { userIds: string[] }) => setOnline(new Set(event.userIds)));
    socket.on('presence', (event: { userId: string; online: boolean }) => setOnline((current) => {
      const next = new Set(current);
      if (event.online) next.add(event.userId);
      else next.delete(event.userId);
      return next;
    }));
    socket.on('typing', (event: { conversationId: string; isTyping: boolean }) => setPeerTyping(event.conversationId, event.isTyping));
    socket.on('message:new', ({ message }: { message: Message }) => {
      const incoming = message.senderId !== userId;
      if (incoming) {
        setPeerTyping(message.conversationId, false);
        socket.emit('message:delivered', { conversationId: message.conversationId, messageId: message.id });
      }
      setHistory((current) => (current?.conversationId === message.conversationId
        ? { ...current, messages: mergeMessages(current.messages, [message]) }
        : current));
      // Reloading keeps order, unread totals and brand-new conversations correct with one code path.
      void loadConversations();
    });
    socket.on('conversation:receipt', (receipt: Receipt) => setConversations((current) => current?.map((conversation) => {
      if (conversation.id !== receipt.conversationId) return conversation;
      if (receipt.userId !== userId) return { ...conversation, peerDeliveredAt: receipt.lastDeliveredAt, peerReadAt: receipt.lastReadAt };
      const readAll = receipt.lastReadAt && conversation.lastMessage && receipt.lastReadAt >= conversation.lastMessage.createdAt;
      return readAll ? { ...conversation, unreadCount: 0 } : conversation;
    }) ?? null));

    return () => {
      typingTimers.forEach((timer) => clearTimeout(timer));
      socket.off();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [loadConversations, openSocket, userId]);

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
    if (!activeId || connections === 0) return;
    let current = true;
    request<{ messages: Message[]; hasMore: boolean }>(`/api/chat/conversations/${activeId}/messages`)
      .then((page) => {
        if (!current) return;
        setHistory((previous) => {
          const unsent = previous?.conversationId === activeId ? previous.messages.filter((message) => message.state) : [];
          return { conversationId: activeId, messages: mergeMessages(unsent, page.messages), hasMore: page.hasMore };
        });
      })
      .catch((cause) => { if (current) notify('error', errorMessage(cause, 'Could not load messages.')); });
    return () => { current = false; };
  }, [activeId, connections, notify, request]);

  // Mark as read only while the conversation is really on screen.
  const lastIncomingId = activeHistory?.messages.findLast((message) => message.senderId !== userId)?.id;
  useEffect(() => {
    if (!activeId || !lastIncomingId || !focused || !connected) return;
    socketRef.current?.emit('conversation:read', { conversationId: activeId, messageId: lastIncomingId });
  }, [activeId, connected, focused, lastIncomingId]);

  async function openContact(contact: Contact) {
    try {
      const { conversation } = await request<{ conversation: Conversation }>('/api/chat/conversations', {
        method: 'POST', body: JSON.stringify({ userId: contact.id }),
      });
      setConversations((current) => [conversation, ...(current ?? []).filter((item) => item.id !== conversation.id)]);
      setActiveId(conversation.id);
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not open the conversation.'));
    }
  }

  async function loadOlder() {
    if (!activeHistory) return;
    const { conversationId, messages } = activeHistory;
    try {
      const page = await request<{ messages: Message[]; hasMore: boolean }>(`/api/chat/conversations/${conversationId}/messages?before=${messages[0].id}`);
      setHistory((current) => (current?.conversationId === conversationId
        ? { conversationId, messages: mergeMessages(current.messages, page.messages), hasMore: page.hasMore }
        : current));
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not load older messages.'));
    }
  }

  /** Retrying reuses the same clientId, so the server never stores the message twice. */
  async function sendMessage(conversationId: string, body: string, clientId = createUuid()) {
    const put = (message: Message) => setHistory((current) => (current?.conversationId === conversationId
      ? { ...current, messages: mergeMessages(current.messages, [message]) }
      : current));
    const local: Message = { id: clientId, clientId, conversationId, body, senderId: userId, createdAt: new Date().toISOString(), state: 'sending' };
    put(local);
    try {
      const socket = socketRef.current;
      if (!socket) throw new Error('Not connected.');
      const reply = await socket.timeout(ackTimeoutMs).emitWithAck('message:send', { conversationId, body, clientId }) as SocketReply<{ message: Message }>;
      if (reply.ok) {
        put(reply.message);
        return;
      }
      notify('error', reply.error.message);
      if (reply.error.code === 'PEER_UNAVAILABLE') void loadConversations();
    } catch {
      notify('error', 'Message not sent. Check your connection and retry.');
    }
    put({ ...local, state: 'failed' });
  }

  return (
    <div className="flex h-full bg-white">
      <div className={`w-full shrink-0 border-r border-slate-200 md:block md:w-80 ${activeId ? 'hidden' : ''}`}>
        <ConversationList activeId={activeId} conversations={conversations} error={loadError} onOpenContact={openContact} onRetry={loadConversations} onSelect={setActiveId} online={online} typing={typing} userId={userId} />
      </div>
      <div className={`min-w-0 flex-1 md:block ${activeId ? '' : 'hidden'}`}>
        {active ? (
          <MessagePane
            connected={connected}
            conversation={active}
            hasMore={activeHistory?.hasMore ?? false}
            key={active.id}
            messages={activeHistory?.messages ?? null}
            onBack={() => setActiveId(null)}
            onLoadOlder={loadOlder}
            onSend={(body, clientId) => sendMessage(active.id, body, clientId)}
            onTyping={(isTyping) => { if (connected) socketRef.current?.emit('typing', { conversationId: active.id, isTyping }); }}
            online={online.has(active.peer.id)}
            typing={typing.has(active.id)}
            userId={userId}
          />
        ) : (
          <div className="grid h-full place-items-center bg-slate-50">
            <EmptyState icon={MessageSquare} title="Select a conversation">Choose a chat on the left, or search for a colleague to start a new one.</EmptyState>
          </div>
        )}
      </div>
    </div>
  );
}
