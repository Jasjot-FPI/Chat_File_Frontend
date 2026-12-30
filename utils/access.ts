import { userRoles } from '../constants/app';
import type { AppUser, ModuleKey } from '../types/auth';

/** The Super Admin always has every module; other users need it enabled. */
export const canUseModule = (user: AppUser, module: ModuleKey): boolean =>
  user.role === userRoles.superAdmin || user[module];
