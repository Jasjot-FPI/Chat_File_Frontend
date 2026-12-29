import type { Conversation, Message } from '../../../components/chat/types';
import type { Folder, StoredFile } from '../../../components/files/types';
import type { AppUser } from '../../../contexts/AuthContext';
import { ApiError } from '../../../services/api';

export const member: AppUser = {
  id: 'me', email: 'member@example.test', displayName: 'Mia Member', role: 'USER',
  isActive: true, chatEnabled: true, fileManagerEnabled: true,
};
export const superAdmin: AppUser = {
  ...member, id: 'admin', displayName: 'Sam Admin', role: 'SUPER_ADMIN', chatEnabled: false, fileManagerEnabled: false,
};

export const conflict = (message = 'A record with those details already exists.', code = 'CONFLICT') => new ApiError(409, code, message);

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
  return { promise, resolve, reject };
}

export const message = (overrides: Partial<Message> = {}): Message => ({
  id: 'm1', conversationId: 'c1', senderId: 'peer', clientId: null, body: 'Hello', createdAt: '2026-01-05T10:00:00.000Z', ...overrides,
});

export const conversation = (overrides: Partial<Conversation> = {}): Conversation => ({
  id: 'c1',
  peer: { id: 'peer', displayName: 'Pat Peer', email: 'pat@example.test', available: true },
  peerDeliveredAt: null, peerReadAt: null, lastMessage: message(), unreadCount: 0, updatedAt: '2026-01-05T10:00:00.000Z',
  ...overrides,
});

const owner = { id: 'owner', displayName: 'Olive Owner' };

export const folder = (overrides: Partial<Folder> = {}): Folder => ({
  id: 'f1', name: 'Reports', parentFolderId: null, createdAt: '2026-01-05T10:00:00.000Z', owner, ...overrides,
});

export const storedFile = (overrides: Partial<StoredFile> = {}): StoredFile => ({
  id: 'd1', name: 'plan.txt', mimeType: 'text/plain', sizeBytes: 2048, preview: 'text',
  createdAt: '2026-01-05T10:00:00.000Z', owner, folder: null, ...overrides,
});
