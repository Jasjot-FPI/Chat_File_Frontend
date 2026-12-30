import { AppShell } from '../../../components/AppShell';
import { UsersPanel } from '../../../components/super-admin/UsersPanel';
import { userRoles } from '../../../constants/app';
import { pageMetadata } from '../../../constants/metadata';

export const metadata = pageMetadata.users;

export default function UsersPage() {
  return <AppShell role={userRoles.superAdmin}><UsersPanel /></AppShell>;
}
