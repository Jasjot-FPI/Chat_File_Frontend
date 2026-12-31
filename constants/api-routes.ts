/** Every API endpoint used by the application. */

const segment = encodeURIComponent;

function withQuery(path: string, query: Record<string, string | null | undefined>): string {
  const pairs = Object.entries(query).filter(([, value]) => value);
  return pairs.length === 0 ? path : `${path}?${pairs.map(([key, value]) => `${key}=${segment(value!)}`).join('&')}`;
}

export const apiRoutes = {
  auth: {
    login: '/api/auth/login',
    refresh: '/api/auth/refresh',
    logout: '/api/auth/logout',
    me: '/api/auth/me',
    forgotPassword: '/api/auth/forgot-password',
    verifyOtp: '/api/auth/verify-otp',
    resetPassword: '/api/auth/reset-password',
  },
  chat: {
    contacts: (search: string) => `/api/chat/contacts?search=${segment(search)}`,
    conversations: '/api/chat/conversations',
    conversation: (conversationId: string) => `/api/chat/conversations/${segment(conversationId)}`,
    messages: (conversationId: string, before?: string, limit?: string) => withQuery(`/api/chat/conversations/${segment(conversationId)}/messages`, { before, limit }),
    search: (conversationId: string, query: string) => `/api/chat/conversations/${segment(conversationId)}/search?q=${segment(query)}`,
    message: (conversationId: string, messageId: string, deleteFor?: 'me' | 'everyone') => withQuery(`/api/chat/conversations/${segment(conversationId)}/messages/${segment(messageId)}`, { for: deleteFor }),
    reaction: (conversationId: string, messageId: string) => `/api/chat/conversations/${segment(conversationId)}/messages/${segment(messageId)}/reaction`,
    forward: (conversationId: string, messageId: string) => `/api/chat/conversations/${segment(conversationId)}/messages/${segment(messageId)}/forward`,
    sendFile: (conversationId: string, clientId: string, replyToId?: string) => withQuery(`/api/chat/conversations/${segment(conversationId)}/attachments`, { clientId, replyToId }),
    attachment: (conversationId: string, messageId: string) => `/api/chat/conversations/${segment(conversationId)}/messages/${segment(messageId)}/attachment`,
    groups: '/api/chat/groups',
    group: (groupId: string) => `/api/chat/groups/${segment(groupId)}`,
    groupMembers: (groupId: string) => `/api/chat/groups/${segment(groupId)}/members`,
    groupMember: (groupId: string, userId: string) => `/api/chat/groups/${segment(groupId)}/members/${segment(userId)}`,
  },
  files: {
    items: (folderId: string | null) => withQuery('/api/files/items', { folderId }),
    search: (query: string) => `/api/files/search?q=${segment(query)}`,
    folders: '/api/files/folders',
    folder: (folderId: string) => `/api/files/folders/${segment(folderId)}`,
    file: (fileId: string) => `/api/files/${segment(fileId)}`,
    upload: (folderId: string | null) => withQuery('/api/files/upload', { folderId }),
    preview: (fileId: string) => `/api/files/${segment(fileId)}/preview`,
    download: (fileId: string) => `/api/files/${segment(fileId)}/download`,
  },
  superAdmin: {
    overview: '/api/super-admin/overview',
    users: '/api/super-admin/users',
    searchUsers: (search: string) => withQuery('/api/super-admin/users', { search }),
    user: (userId: string) => `/api/super-admin/users/${segment(userId)}`,
    resetPassword: (userId: string) => `/api/super-admin/users/${segment(userId)}/reset-password`,
  },
} as const;
