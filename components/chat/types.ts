export interface Contact {
  id: string;
  displayName: string;
  email: string;
}

export interface Attachment {
  name: string;
  mimeType: string;
  sizeBytes: number;
}

/** The message a reply refers to. */
export interface QuotedMessage {
  id: string;
  senderId: string;
  body: string;
  deletedAt?: string | null;
  sender?: { displayName: string };
  attachment?: { name: string } | null;
}

export interface Reaction {
  userId: string;
  emoji: string;
  user: { displayName: string };
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  clientId: string | null;
  /** Empty when the message is a file. */
  body: string;
  attachment?: Attachment | null;
  replyTo?: QuotedMessage | null;
  isForwarded?: boolean;
  editedAt?: string | null;
  /** Deleted for everyone: only a notice is shown. */
  deletedAt?: string | null;
  reactions?: Reaction[];
  createdAt: string;
  /** Missing on messages the server has not confirmed yet. */
  sender?: { displayName: string };
  /** Set only on messages the server has not confirmed yet. */
  state?: 'sending' | 'failed';
  /** The file being sent, kept for a retry. */
  file?: File;
}

export interface GroupMember extends Contact {
  available: boolean;
  isAdmin: boolean;
  lastDeliveredAt: string | null;
  lastReadAt: string | null;
}

export interface Group {
  name: string;
  members: GroupMember[];
}

/** Either a direct chat with a peer, or a group. */
export type Conversation = ConversationBase & (
  | { peer: Contact & { available: boolean; lastSeenAt?: string | null }; group: null }
  | { peer: null; group: Group }
);

interface ConversationBase {
  id: string;
  /** Only for direct chats. Groups have these times per member. */
  peerDeliveredAt: string | null;
  peerReadAt: string | null;
  lastMessage: Message | null;
  unreadCount: number;
  /** This user's own settings. */
  pinned?: boolean;
  archived?: boolean;
  updatedAt: string;
}

export interface Receipt {
  conversationId: string;
  userId: string;
  lastDeliveredAt: string | null;
  lastReadAt: string | null;
}

export type SocketReply<T = object> = ({ ok: true } & T) | { ok: false; error: { code: string; message: string } };
