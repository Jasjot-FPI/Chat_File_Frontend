import { emojiGroups, type Emoji } from '../../constants/emojis';
import { limits } from '../../constants/app';
import { formatDate, formatDay, formatTime, isSameDay } from '../../utils/format';
import type { Conversation, Message, QuotedMessage, Reaction, Receipt } from './types';

export const conversationName = (conversation: Conversation): string =>
  (conversation.group ? conversation.group.name : conversation.peer.displayName);

/** In a group it says who is typing. */
export function typingText(conversation: Conversation, typistId: string): string {
  const typist = conversation.group?.members.find((member) => member.id === typistId);
  return typist ? `${typist.displayName} is typing…` : 'typing…';
}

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

/** A direct chat that was just opened has no messages yet, so the server does not list it. Keep it on top. */
export function mergeConversations(current: Conversation[] | null, listed: Conversation[]): Conversation[] {
  const known = new Set(listed.map((conversation) => conversation.id));
  const fresh = current?.filter((conversation) => !conversation.group && !conversation.lastMessage && !known.has(conversation.id)) ?? [];
  return [...fresh, ...listed];
}

/** Updates the ticks of the other person, or the unread count when this user read the chat in another tab. */
export function applyReceipt(conversation: Conversation, receipt: Receipt, userId: string): Conversation {
  if (conversation.id !== receipt.conversationId) return conversation;
  if (receipt.userId !== userId) {
    const { lastDeliveredAt, lastReadAt } = receipt;
    if (!conversation.group) return { ...conversation, peerDeliveredAt: lastDeliveredAt, peerReadAt: lastReadAt };
    const members = conversation.group.members.map((member) => (member.id === receipt.userId ? { ...member, lastDeliveredAt, lastReadAt } : member));
    return { ...conversation, group: { ...conversation.group, members } };
  }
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

/** In a group, a message is delivered or read once that is true for every other member who can still use Chat. */
export function messageStatus(message: Message, { group, peerReadAt, peerDeliveredAt }: Conversation): MessageStatus {
  if (message.state) return 'Sending';
  const receivers = group
    ? group.members.filter((member) => member.id !== message.senderId && member.available)
    : [{ lastDeliveredAt: peerDeliveredAt, lastReadAt: peerReadAt }];
  const reached = (key: 'lastDeliveredAt' | 'lastReadAt') =>
    receivers.length > 0 && receivers.every((receiver) => (receiver[key] ?? '') >= message.createdAt);
  if (reached('lastReadAt')) return 'Read';
  return reached('lastDeliveredAt') ? 'Delivered' : 'Sent';
}

/** The time for messages from today, otherwise the date. */
export const formatMessageDate = (createdAt: string): string =>
  (isSameDay(createdAt, new Date().toISOString()) ? formatTime(createdAt) : formatDate(createdAt));

export function lastMessageText({ lastMessage, group }: Conversation, userId: string): string {
  if (!lastMessage) return 'No messages yet';
  if (lastMessage.deletedAt) return deletedText(lastMessage.senderId === userId);
  const text = lastMessage.attachment ? attachmentText(lastMessage.attachment.name) : lastMessage.body;
  if (lastMessage.senderId === userId) return `You: ${text}`;
  return group && lastMessage.sender ? `${lastMessage.sender.displayName}: ${text}` : text;
}

/** Replaces the selected part of a text, or inserts at the cursor. Returns the new cursor position too. */
export const insertText = (text: string, added: string, start: number, end: number): { text: string; cursor: number } =>
  ({ text: text.slice(0, start) + added + text.slice(end), cursor: start + added.length });

/** Emojis with a word that starts with the search, or one group when nothing is searched. */
export function findEmojis(search: string, groupName: string): Emoji[] {
  const query = search.trim().toLowerCase();
  if (!query) return emojiGroups.find((group) => group.name === groupName)?.emojis ?? [];
  return emojiGroups.flatMap((group) => group.emojis).filter(({ words }) => ` ${words}`.includes(` ${query}`));
}

export const voiceMessageName = 'Voice message';

export const attachmentText = (name: string): string => (name.startsWith(voiceMessageName) ? `🎤 ${voiceMessageName}` : `📎 ${name}`);
export const deletedText = (mine: boolean): string => (mine ? 'You deleted this message' : 'This message was deleted');

/** Seconds as 0:05. */
export const formatDuration = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function lastSeenText(lastSeenAt?: string | null): string {
  if (!lastSeenAt) return 'Offline';
  const day = formatDay(lastSeenAt);
  return `Last seen ${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day} at ${formatTime(lastSeenAt)}`;
}

/** Cuts a text into plain parts and web links. Punctuation after a link is not part of it. */
export function splitLinks(text: string): { text: string; href?: string }[] {
  return text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,!?;:'()])/i)
    .map((part, index) => (index % 2 === 1 ? { text: part, href: part } : { text: part }))
    .filter((part) => part.text !== '');
}

export interface ReactionCount { emoji: string; count: number; names: string; mine: boolean }

export function countReactions(reactions: Reaction[] = [], userId: string): ReactionCount[] {
  return [...Map.groupBy(reactions, (reaction) => reaction.emoji)].map(([emoji, group]) => ({
    emoji,
    count: group.length,
    names: group.map((reaction) => (reaction.userId === userId ? 'You' : reaction.user.displayName)).join(', '),
    mine: group.some((reaction) => reaction.userId === userId),
  }));
}

export const quoteOf = ({ id, senderId, body, sender, attachment }: Message): QuotedMessage => ({ id, senderId, body, sender, attachment });

/** Replaces a changed message, also where it is quoted. */
export const applyMessageUpdate = (messages: Message[], changed: Message): Message[] => messages.map((message) => {
  if (message.id === changed.id) return changed;
  return message.replyTo?.id === changed.id ? { ...message, replyTo: { ...quoteOf(changed), deletedAt: changed.deletedAt } } : message;
});

export const canEdit = (message: Message, userId: string, now = Date.now()): boolean =>
  message.senderId === userId && !message.attachment && !message.isForwarded && !message.deletedAt
  && now - Date.parse(message.createdAt) < limits.messageEditMinutes * 60_000;

export const applyLastSeen = (conversation: Conversation, peerId: string, lastSeenAt: string): Conversation =>
  (!conversation.group && conversation.peer.id === peerId ? { ...conversation, peer: { ...conversation.peer, lastSeenAt } } : conversation);

/** Pinned chats first; otherwise the order stays. */
export const pinnedFirst = (conversations: Conversation[]): Conversation[] =>
  conversations.toSorted((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false));
