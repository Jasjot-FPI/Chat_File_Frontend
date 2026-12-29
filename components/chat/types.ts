export interface Contact {
  id: string;
  displayName: string;
  email: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  clientId: string | null;
  body: string;
  createdAt: string;
  /** Set only on messages the server has not confirmed yet. */
  state?: 'sending' | 'failed';
}

export interface Conversation {
  id: string;
  peer: Contact & { available: boolean };
  peerDeliveredAt: string | null;
  peerReadAt: string | null;
  lastMessage: Message | null;
  unreadCount: number;
  updatedAt: string;
}

export interface Receipt {
  conversationId: string;
  userId: string;
  lastDeliveredAt: string | null;
  lastReadAt: string | null;
}

export type SocketReply<T = object> = ({ ok: true } & T) | { ok: false; error: { code: string; message: string } };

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
