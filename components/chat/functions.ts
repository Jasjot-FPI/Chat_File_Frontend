import { formatDate, formatTime, isSameDay } from '../../utils/format';
import type { Conversation, Message, Receipt } from './types';

/** Combines confirmed messages with local ones, replacing a local copy once the server confirms it. */
export function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const ids = new Set(incoming.map((message) => message.id));
  const clientIds = new Set(incoming.map((message) => message.clientId).filter(Boolean));
  const kept = current.filter((message) => !ids.has(message.id) && !(message.clientId && clientIds.has(message.clientId)));
  return [...kept, ...incoming].sort((a, b) =>
    Number(Boolean(a.state)) - Number(Boolean(b.state))
    || a.createdAt.localeCompare(b.createdAt)
    || a.id.localeCompare(b.id));
}

/** A chat that was just opened has no messages yet, so the server does not list it. Keep it on top. */
export function mergeConversations(current: Conversation[] | null, listed: Conversation[]): Conversation[] {
  const known = new Set(listed.map((conversation) => conversation.id));
  const fresh = current?.filter((conversation) => !conversation.lastMessage && !known.has(conversation.id)) ?? [];
  return [...fresh, ...listed];
}

/** Updates the ticks of the other person, or the unread count when this user read the chat in another tab. */
export function applyReceipt(conversation: Conversation, receipt: Receipt, userId: string): Conversation {
  if (conversation.id !== receipt.conversationId) return conversation;
  if (receipt.userId !== userId) return { ...conversation, peerDeliveredAt: receipt.lastDeliveredAt, peerReadAt: receipt.lastReadAt };
  const readAll = receipt.lastReadAt && conversation.lastMessage && receipt.lastReadAt >= conversation.lastMessage.createdAt;
  return readAll ? { ...conversation, unreadCount: 0 } : conversation;
}

/** Returns a copy of the set with the id added or removed. */
export function withMember(ids: ReadonlySet<string>, id: string, included: boolean): ReadonlySet<string> {
  const next = new Set(ids);
  if (included) next.add(id);
  else next.delete(id);
  return next;
}

export type MessageStatus = 'Sending' | 'Read' | 'Delivered' | 'Sent';

export function messageStatus(message: Message, { peerReadAt, peerDeliveredAt }: Conversation): MessageStatus {
  if (message.state) return 'Sending';
  if (peerReadAt && peerReadAt >= message.createdAt) return 'Read';
  if (peerDeliveredAt && peerDeliveredAt >= message.createdAt) return 'Delivered';
  return 'Sent';
}

/** The time for messages from today, otherwise the date. */
export const formatMessageDate = (createdAt: string): string =>
  (isSameDay(createdAt, new Date().toISOString()) ? formatTime(createdAt) : formatDate(createdAt));

export function lastMessageText(message: Message | null, userId: string): string {
  return message ? `${message.senderId === userId ? 'You: ' : ''}${message.body}` : 'No messages yet';
}
