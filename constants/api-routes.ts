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
    messages: (conversationId: string, before?: string) => withQuery(`/api/chat/conversations/${segment(conversationId)}/messages`, { before }),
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
