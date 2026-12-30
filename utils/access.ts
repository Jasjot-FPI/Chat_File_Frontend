import { userRoles } from '../constants/app';
import type { AppUser, ModuleKey } from '../types/auth';

/** The Super Admin always has the File Manager, and never Chat unless it is enabled. */
export const canUseModule = (user: AppUser, module: ModuleKey): boolean =>
  user[module] || (module === 'fileManagerEnabled' && user.role === userRoles.superAdmin);
