export interface Overview {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  chatEnabledUsers: number;
  fileManagerEnabledUsers: number;
}

export interface ManagedUser {
  id: string;
  displayName: string;
  email: string;
  isActive: boolean;
  chatEnabled: boolean;
  fileManagerEnabled: boolean;
  createdAt: string;
}

export type UserUpdate = Partial<Pick<ManagedUser, 'displayName' | 'email' | 'isActive' | 'chatEnabled' | 'fileManagerEnabled'>>;
