import type { userRoles } from '../constants/app';

export type UserRole = (typeof userRoles)[keyof typeof userRoles];

export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  chatEnabled: boolean;
  fileManagerEnabled: boolean;
}

export type ModuleKey = 'chatEnabled' | 'fileManagerEnabled';

export interface SessionResponse {
  accessToken: string;
  user: AppUser;
}
