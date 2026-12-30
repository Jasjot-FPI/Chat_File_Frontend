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
