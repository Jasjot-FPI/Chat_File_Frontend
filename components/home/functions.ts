import { FolderOpen, MessageSquare, type LucideIcon } from 'lucide-react';
import { pageRoutes } from '../../constants/app';
import { pageMetadata } from '../../constants/metadata';
import type { AppUser, ModuleKey } from '../../types/auth';

interface ModuleCard {
  key: ModuleKey;
  href: typeof pageRoutes.chat | typeof pageRoutes.files;
  title: string;
  description: string;
  icon: LucideIcon;
}

const moduleCards: ModuleCard[] = [
  { key: 'chatEnabled', href: pageRoutes.chat, ...pageMetadata.chat, icon: MessageSquare },
  { key: 'fileManagerEnabled', href: pageRoutes.files, ...pageMetadata.files, icon: FolderOpen },
];

/** The modules a user can open from the home page. */
export const enabledModules = (user: AppUser | null): ModuleCard[] => moduleCards.filter(({ key }) => user?.[key]);
