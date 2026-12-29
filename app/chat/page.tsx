import type { Metadata } from 'next';
import { AppShell } from '../../components/AppShell';
import { ChatModule } from '../../components/chat/ChatModule';

export const metadata: Metadata = { title: 'Chat' };

export default function ChatPage() {
  return <AppShell fill module="chatEnabled" role="USER"><ChatModule /></AppShell>;
}
