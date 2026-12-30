import { AppShell } from '../../components/AppShell';
import { OverviewPanel } from '../../components/super-admin/OverviewPanel';
import { userRoles } from '../../constants/app';
import { pageMetadata } from '../../constants/metadata';

export const metadata = pageMetadata.superAdmin;

export default function OverviewPage() {
  return <AppShell role={userRoles.superAdmin}><OverviewPanel /></AppShell>;
}
