import { AppShell } from '../../components/AppShell';
import { ChatModule } from '../../components/chat/ChatModule';
import { userRoles } from '../../constants/app';
import { pageMetadata } from '../../constants/metadata';

export const metadata = pageMetadata.chat;

export default function ChatPage() {
  return <AppShell fill module="chatEnabled" role={userRoles.user}><ChatModule /></AppShell>;
}
