import { AppShell } from '../components/AppShell';
import { HomePanel } from '../components/home/HomePanel';
import { userRoles } from '../constants/app';
import { pageMetadata } from '../constants/metadata';

export const metadata = pageMetadata.home;

export default function HomePage() {
  return <AppShell role={userRoles.user}><HomePanel /></AppShell>;
}
