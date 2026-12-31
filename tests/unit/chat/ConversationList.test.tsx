import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ConversationList } from '../../../components/chat/ConversationList';
import { answer, auth, resetAuth } from '../helpers/auth-mock';
import { conversation, deferred, groupConversation, message } from '../helpers/fixtures';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));

const contact = (name: string) => ({ id: name, displayName: name, email: `${name}@example.test` });
const handlers = { onSelect: vi.fn(), onOpenContact: vi.fn(), onNewGroup: vi.fn(), onRetry: vi.fn() };
type Props = React.ComponentProps<typeof ConversationList>;
const show = (props: Partial<Props> = {}) => render(
  <ConversationList activeId={null} conversations={[conversation()]} error="" online={new Set()} typing={new Map()} userId="me" {...handlers} {...props} />,
);
const search = (value: string) => fireEvent.change(screen.getByLabelText('Search people'), { target: { value } });
const wait = (ms = 200) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => { resetAuth(); vi.useFakeTimers(); });

describe('conversations', () => {
  test('show the peer, last message and unread count', () => {
    show({ conversations: [conversation({ unreadCount: 3 })], online: new Set(['peer']) });
    const row = screen.getByRole('button', { name: /Pat Peer/ });
    expect(within(row).getByText('Hello')).toBeInTheDocument();
    expect(within(row).getByLabelText('3 unread')).toBeInTheDocument();
    expect(within(row).getByRole('img', { name: 'Online' })).toBeInTheDocument();
    fireEvent.click(row);
    expect(handlers.onSelect).toHaveBeenCalledWith('c1');
  });

  test('mark own messages, cap the count and show the time for today', () => {
    const lastMessage = message({ senderId: 'me', createdAt: new Date().toISOString() });
    show({ activeId: 'c1', conversations: [conversation({ lastMessage, unreadCount: 120 })] });
    expect(screen.getByText('You: Hello')).toBeInTheDocument();
    expect(screen.getByText('99+')).toBeInTheDocument();
    expect(screen.getByRole('button', { current: true })).toHaveTextContent('Pat Peer');
  });

  test('conflict: typing takes the place of the last message', () => {
    show({ typing: new Map([['c1', 'peer']]) });
    expect(screen.getByText('typing…')).toBeInTheDocument();
    expect(screen.queryByText('Hello')).toBeNull();
  });

  test('handle a chat without messages', () => {
    show({ conversations: [conversation({ lastMessage: null })] });
    expect(screen.getByText('No messages yet')).toBeInTheDocument();
  });

  test('show loading, then an error that can be retried', () => {
    const { rerender } = show({ conversations: null });
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(<ConversationList activeId={null} conversations={null} error="Offline" online={new Set()} typing={new Map()} userId="me" {...handlers} />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(handlers.onRetry).toHaveBeenCalledTimes(1);
  });

  test('conflict: a failed reload does not hide conversations already loaded', () => {
    show({ error: 'Offline' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Pat Peer')).toBeInTheDocument();
  });
});

describe('people', () => {
  test('can be browsed from the empty state and opened', async () => {
    answer({ 'GET /api/chat/contacts?search=': () => ({ contacts: [contact('Ann')] }) });
    show({ conversations: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Start a chat' }));
    await wait();
    fireEvent.click(screen.getByRole('button', { name: /Ann/ }));
    expect(handlers.onOpenContact).toHaveBeenCalledWith(contact('Ann'));
    expect(screen.getByRole('heading', { name: 'Chats' })).toBeInTheDocument();
  });

  test('typing quickly sends one encoded request', async () => {
    answer({ 'GET /api/chat/contacts?search=a%26b': () => ({ contacts: [] }) });
    show();
    search('a');
    await wait(100);
    search(' a&b ');
    await wait();
    expect(auth.request).toHaveBeenCalledTimes(1);
    expect(screen.getByText('No one found')).toBeInTheDocument();
  });

  test('conflict: a slow answer to an older search is ignored', async () => {
    const slow = deferred<object>();
    answer({
      'GET /api/chat/contacts?search=a': () => slow.promise,
      'GET /api/chat/contacts?search=ab': () => ({ contacts: [contact('Newer')] }),
    });
    show();
    search('a');
    await wait();
    search('ab');
    await wait();
    await act(async () => { slow.resolve({ contacts: [contact('Older')] }); });
    expect(screen.getByText('Newer')).toBeInTheDocument();
    expect(screen.queryByText('Older')).toBeNull();
  });

  test('a failed search finds no one, and closing returns to the chats', async () => {
    auth.request.mockRejectedValue(new Error('x'));
    show();
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    await wait();
    expect(screen.getByText('No one found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to chats' }));
    expect(screen.getByText('Pat Peer')).toBeInTheDocument();
  });
});

describe('groups', () => {
  test('can be shown on their own', () => {
    show({ conversations: [conversation(), groupConversation()], typing: new Map([['g1', 'quinn']]) });
    expect(screen.getByText('Quinn is typing…')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Groups' }));
    expect(screen.queryByText('Pat Peer')).toBeNull();
    expect(screen.getByText('Team')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByText('Pat Peer')).toBeInTheDocument();
  });

  test('can be created from the header and from the empty section', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'New group' }));
    fireEvent.click(screen.getByRole('button', { name: 'Groups' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create a group' }));
    expect(handlers.onNewGroup).toHaveBeenCalledTimes(2);
  });
});

test('pinned chats come first, and archived ones have their own section', () => {
  const team = groupConversation({ pinned: true });
  show({ conversations: [conversation(), team, conversation({ id: 'c9', archived: true, peer: { id: 'old', displayName: 'Old Friend', email: '', available: true } })] });
  expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([expect.stringContaining('Team'), expect.stringContaining('Pat Peer')]);
  expect(screen.getByRole('img', { name: 'Pinned' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Archived' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
  expect(screen.getByText('Old Friend')).toBeInTheDocument();
});
