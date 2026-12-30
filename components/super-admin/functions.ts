import type { ManagedUser } from './types';

export const userFilters = {
  all: { label: 'All users', matches: () => true },
  active: { label: 'Active', matches: (user: ManagedUser) => user.isActive },
  inactive: { label: 'Inactive', matches: (user: ManagedUser) => !user.isActive },
  chat: { label: 'Chat enabled', matches: (user: ManagedUser) => user.chatEnabled },
  files: { label: 'File Manager enabled', matches: (user: ManagedUser) => user.fileManagerEnabled },
};
export type UserFilter = keyof typeof userFilters;

export const replaceUser = (users: ManagedUser[] | null, updated: ManagedUser): ManagedUser[] | null =>
  users?.map((user) => (user.id === updated.id ? updated : user)) ?? null;

export const accessMessage = (module: string, enabled: boolean, user: ManagedUser): string =>
  `${module} ${enabled ? 'enabled' : 'disabled'} for ${user.displayName}.`;
