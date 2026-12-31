/** Application-wide constants. Also used by proxy.ts, so keep browser and React code out of this file. */

export const appName = 'Chat & Files';
export const appDescription = 'Team chat and file management.';

export const userRoles = { superAdmin: 'SUPER_ADMIN', user: 'USER' } as const;

/** Page addresses. API addresses are in api-routes.ts. */
export const pageRoutes = {
  home: '/',
  login: '/login',
  forgotPassword: '/forgot-password',
  chat: '/chat',
  files: '/files',
  superAdmin: '/super-admin',
  users: '/super-admin/users',
} as const;

/** Pages that open without signing in. Every other page is protected by proxy.ts. */
export const publicPages: readonly string[] = [pageRoutes.login, pageRoutes.forgotPassword];

export const homeByRole = {
  [userRoles.superAdmin]: pageRoutes.superAdmin,
  [userRoles.user]: pageRoutes.home,
} as const;

/** Lets proxy.ts know that someone is signed in, and with which role. It is a hint, not a credential. */
export const sessionCookie = {
  name: 'session_role',
  maxAgeSeconds: 30 * 24 * 60 * 60, // Same as the refresh token of the API.
} as const;

export const sessionRefreshLock = 'session-refresh';
/** Tells the other tabs of this browser about a sign-out. */
export const signOutChannel = 'sign-out';

export const socketNamespaces = { chat: '/chat', calls: '/calls', session: '/session' } as const;

/** Names agreed with the API. Events of Socket.IO itself, such as "connect", are not listed. */
export const socketEvents = {
  sessionUpdated: 'session:updated',
  sessionEnded: 'session:ended',
  presence: 'presence',
  presenceSnapshot: 'presence:snapshot',
  typing: 'typing',
  messageSend: 'message:send',
  messageNew: 'message:new',
  messageUpdated: 'message:updated',
  messageDelivered: 'message:delivered',
  conversationRead: 'conversation:read',
  conversationReceipt: 'conversation:receipt',
  conversationUpdated: 'conversation:updated',
  callStart: 'call:start',
  callIncoming: 'call:incoming',
  callAccept: 'call:accept',
  callJoined: 'call:joined',
  callLeft: 'call:left',
  callOngoing: 'call:ongoing',
  callSignal: 'call:signal',
  callEnd: 'call:end',
  callEnded: 'call:ended',
} as const;

export const errorCodes = {
  unauthenticated: 'UNAUTHENTICATED',
  moduleDisabled: 'MODULE_DISABLED',
  peerUnavailable: 'PEER_UNAVAILABLE',
  network: 'NETWORK_ERROR',
  requestFailed: 'REQUEST_FAILED',
} as const;

/** Milliseconds. */
export const timing = {
  searchDelay: 250,
  contactSearchDelay: 200,
  messageAckTimeout: 10_000,
  typingInterval: 2500,
  peerTypingTimeout: 5000,
  downloadUrlLifetime: 60_000,
  messageHighlight: 2000,
  successToast: 4000,
  errorToast: 8000,
} as const;

export const limits = {
  uploadMegabytes: 25, // Same as MAX_UPLOAD_MB of the API. next.config.ts must allow a little more.
  messageLength: 4000,
  messageEditMinutes: 15, // Same as the API.
  groupNameLength: 100,
  itemNameLength: 200,
  fileSearchLength: 100,
  userNameMinLength: 2,
  userNameMaxLength: 100,
  passwordMinLength: 5,
  previewRows: 500,
  previewColumns: 50,
  visibleToasts: 4,
} as const;
