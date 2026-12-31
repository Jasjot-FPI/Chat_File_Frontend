import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ChatModule } from '../../../components/chat/ChatModule';
import type { Conversation, Message } from '../../../components/chat/types';
import { answer, auth, bodyOf, callsTo, resetAuth } from '../helpers/auth-mock';
import { FakeSocket } from '../helpers/fake-socket';
import { conflict, conversation, deferred, groupConversation, groupMember, message, peer } from '../helpers/fixtures';
import { notify } from '../helpers/toast-mock';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));

const listPath = '/api/chat/conversations';
const messagesPath = `${listPath}/c1/messages`;
let socket: FakeSocket;
let conversations: Conversation[];
let page: { messages: Message[]; hasMore: boolean };
let routes: Parameters<typeof answer>[0];

beforeEach(() => {
  resetAuth();
  socket = new FakeSocket();
  auth.openSocket.mockReturnValue(socket.asSocket());
  conversations = [conversation()];
  page = { messages: [message()], hasMore: false };
  routes = { [`GET ${listPath}`]: () => ({ conversations }), [`GET ${messagesPath}`]: () => page };
  answer(routes);
});

const row = () => screen.findByRole('button', { name: /Pat Peer/ });
const pane = () => within(screen.getByRole('region', { name: 'Chat with Pat Peer' }));
const list = () => within(screen.getByRole('region', { name: 'Conversations' }));

async function connect() {
  const view = render(<ChatModule />);
  await socket.receive('connect');
  return view;
}
async function open() {
  const view = await connect();
  fireEvent.click(await row());
  await pane().findByText('Hello');
  return view;
}
async function send(text: string) {
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: text } });
  await act(async () => { fireEvent.keyDown(screen.getByLabelText('Message'), { key: 'Enter' }); });
}

describe('conversations', () => {
  test('load on connect and acknowledge unread messages', async () => {
    conversations = [conversation({ unreadCount: 2 })];
    await connect();
    await row();
    expect(socket.emit).toHaveBeenCalledWith('message:delivered', { conversationId: 'c1', messageId: 'm1' });
    expect(screen.getByText('Select a conversation')).toBeInTheDocument();
  });

  test('can be retried after an error', async () => {
    routes[`GET ${listPath}`] = () => { throw conflict('Busy.'); };
    await connect();
    expect(await screen.findByText('Busy.')).toBeInTheDocument();
    routes[`GET ${listPath}`] = () => ({ conversations });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await row();
  });

  test('conflict: when reloads overlap, the newest one wins', async () => {
    const slow = deferred<object>();
    routes[`GET ${listPath}`] = () => slow.promise;
    await connect();
    routes[`GET ${listPath}`] = () => ({ conversations: [conversation({ lastMessage: message({ body: 'Newest' }) })] });
    await socket.receive('message:new', { message: message({ body: 'Newest' }) });
    await screen.findByText('Newest');
    await act(async () => { slow.resolve({ conversations: [conversation({ lastMessage: message({ body: 'Stale' }) })] }); });
    expect(screen.queryByText('Stale')).toBeNull();
    expect(screen.getByText('Newest')).toBeInTheDocument();
  });

  test('the socket is closed with the module', async () => {
    const { unmount } = await connect();
    unmount();
    expect(socket.off).toHaveBeenCalled();
    expect(socket.disconnect).toHaveBeenCalled();
  });
});

describe('opening a contact', () => {
  const contact = peer;
  async function choose() {
    routes['GET /api/chat/contacts?search='] = () => ({ contacts: [contact] });
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    fireEvent.click(await row());
  }

  test('conflict: an existing conversation is reused, not listed twice', async () => {
    routes[`POST ${listPath}`] = () => ({ conversation: conversation() });
    await connect();
    await row();
    await choose();
    await screen.findByRole('region', { name: 'Chat with Pat Peer' });
    expect(bodyOf('POST', listPath)).toEqual({ userId: 'peer' });
    expect(list().getAllByText('Pat Peer')).toHaveLength(1);
  });

  test('conflict: a new empty chat survives a reload that does not list it yet', async () => {
    conversations = [];
    page = { messages: [], hasMore: false };
    routes[`POST ${listPath}`] = () => ({ conversation: conversation({ lastMessage: null }) });
    await connect();
    await choose();
    await screen.findByRole('region', { name: 'Chat with Pat Peer' });
    await socket.receive('connect');
    await waitFor(() => expect(callsTo('GET', listPath)).toHaveLength(2));
    expect(list().getByText('Pat Peer')).toBeInTheDocument();
  });

  test('conflict: a 409 is shown and nothing opens', async () => {
    routes[`POST ${listPath}`] = () => { throw conflict('This person is no longer available for chat.', 'PEER_UNAVAILABLE'); };
    await connect();
    await choose();
    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'This person is no longer available for chat.'));
    expect(screen.getByText('Select a conversation')).toBeInTheDocument();
  });
});

describe('sending', () => {
  const confirm = (body: string, clientId: string) => message({ id: 'server', senderId: 'me', body, clientId, createdAt: '2026-01-05T11:00:00.000Z' });

  test('shows the message at once and then as sent', async () => {
    const reply = deferred<object>();
    socket.emitWithAck.mockReturnValue(reply.promise);
    await open();
    await send('Hi');
    expect(pane().getByRole('img', { name: 'Sending' })).toBeInTheDocument();
    const [event, payload] = socket.emitWithAck.mock.calls[0];
    expect([event, payload]).toEqual(['message:send', { conversationId: 'c1', body: 'Hi', clientId: expect.any(String) }]);
    await act(async () => { reply.resolve({ ok: true, message: confirm('Hi', payload.clientId) }); });
    expect(pane().getByRole('img', { name: 'Sent' })).toBeInTheDocument();
  });

  test('conflict: the broadcast arriving before the confirmation does not duplicate the message', async () => {
    const reply = deferred<object>();
    socket.emitWithAck.mockReturnValue(reply.promise);
    await open();
    await send('Hi');
    const stored = confirm('Hi', socket.emitWithAck.mock.calls[0][1].clientId);
    await socket.receive('message:new', { message: stored });
    await act(async () => { reply.resolve({ ok: true, message: stored }); });
    expect(pane().getAllByText('Hi')).toHaveLength(1);
    expect(pane().getByRole('img', { name: 'Sent' })).toBeInTheDocument();
  });

  test('conflict: a lost confirmation is retried with the same client id', async () => {
    socket.emitWithAck.mockRejectedValueOnce(new Error('timeout'));
    await open();
    await send('Hi');
    expect(notify).toHaveBeenCalledWith('error', 'Message not sent. Check your connection and retry.');
    const { clientId } = socket.emitWithAck.mock.calls[0][1];
    socket.emitWithAck.mockResolvedValueOnce({ ok: true, message: confirm('Hi', clientId) });
    await act(async () => { fireEvent.click(pane().getByRole('button', { name: /Retry/ })); });
    expect(socket.emitWithAck.mock.calls[1][1].clientId).toBe(clientId);
    expect(pane().getAllByText('Hi')).toHaveLength(1);
    expect(pane().queryByRole('button', { name: /Retry/ })).toBeNull();
  });

  test('conflict: a peer who left is reported and the conversation is reloaded', async () => {
    socket.emitWithAck.mockResolvedValue({ ok: false, error: { code: 'PEER_UNAVAILABLE', message: 'Gone.' } });
    await open();
    conversations = [conversation({ peer: { ...peer, available: false } })];
    await send('Hi');
    expect(notify).toHaveBeenCalledWith('error', 'Gone.');
    expect(await pane().findByText(/can’t receive messages/)).toBeInTheDocument();
    expect(pane().getByRole('button', { name: /Retry/ })).toBeInTheDocument();
  });

  test('conflict: a reused client id is reported and the message is marked as not sent', async () => {
    socket.emitWithAck.mockResolvedValue({ ok: false, error: { code: 'CONFLICT', message: 'A record with those details already exists.' } });
    await open();
    await send('Hi');
    expect(notify).toHaveBeenCalledWith('error', 'A record with those details already exists.');
    expect(pane().getByRole('button', { name: /Retry/ })).toBeInTheDocument();
    expect(callsTo('GET', listPath)).toHaveLength(1);
  });

  test('conflict: reconnecting reloads the history but keeps unsent messages', async () => {
    socket.emitWithAck.mockRejectedValue(new Error('timeout'));
    await open();
    await send('Unsent');
    page = { messages: [message(), message({ id: 'm2', body: 'Missed', createdAt: '2026-01-05T10:01:00.000Z' })], hasMore: false };
    await socket.receive('disconnect');
    expect(pane().getByText('Reconnecting…')).toBeInTheDocument();
    await socket.receive('connect');
    expect(await pane().findByText('Missed')).toBeInTheDocument();
    expect(pane().getByText('Unsent')).toBeInTheDocument();
  });
});

describe('history', () => {
  test('older messages are added before the current ones', async () => {
    page = { messages: [message()], hasMore: true };
    routes[`GET ${messagesPath}?before=m1`] = () => ({ messages: [message({ id: 'm0', body: 'Older', createdAt: '2026-01-04T10:00:00.000Z' })], hasMore: false });
    await open();
    fireEvent.click(pane().getByRole('button', { name: 'Load older messages' }));
    await pane().findByText('Older');
    expect(pane().getAllByText(/^(Older|Hello)$/).map((element) => element.textContent)).toEqual(['Older', 'Hello']);
    expect(pane().queryByRole('button', { name: 'Load older messages' })).toBeNull();
  });

  test('errors are shown', async () => {
    page = { messages: [message()], hasMore: true };
    routes[`GET ${messagesPath}?before=m1`] = () => { throw new Error('x'); };
    await open();
    fireEvent.click(pane().getByRole('button', { name: 'Load older messages' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'Could not load older messages.'));
  });

  test('conflict: a slow history does not appear in the conversation opened after it', async () => {
    const slow = deferred<object>();
    conversations = [conversation(), conversation({ id: 'c2', peer: { ...peer, id: 'p2', displayName: 'Quinn' }, lastMessage: null })];
    routes[`GET ${messagesPath}`] = () => slow.promise;
    routes[`GET ${listPath}/c2/messages`] = () => ({ messages: [message({ id: 'q', conversationId: 'c2', body: 'From Quinn' })], hasMore: false });
    await connect();
    fireEvent.click(await row());
    fireEvent.click(screen.getByRole('button', { name: /Quinn/ }));
    const quinn = within(await screen.findByRole('region', { name: 'Chat with Quinn' }));
    await quinn.findByText('From Quinn');
    await act(async () => { slow.resolve({ messages: [message({ body: 'Wrong chat' })], hasMore: false }); });
    expect(screen.queryByText('Wrong chat')).toBeNull();
    expect(quinn.getByText('From Quinn')).toBeInTheDocument();
  });

  test('a failed load is reported', async () => {
    routes[`GET ${messagesPath}`] = () => { throw new Error('x'); };
    await connect();
    fireEvent.click(await row());
    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'Could not load messages.'));
  });
});

describe('live events', () => {
  test('presence follows the snapshot and later changes', async () => {
    await connect();
    await row();
    await socket.receive('presence:snapshot', { userIds: ['peer'] });
    expect(screen.getByRole('img', { name: 'Online' })).toBeInTheDocument();
    await socket.receive('presence', { userId: 'peer', online: false });
    expect(screen.queryByRole('img', { name: 'Online' })).toBeNull();
    await socket.receive('presence', { userId: 'peer', online: true });
    expect(screen.getByRole('img', { name: 'Online' })).toBeInTheDocument();
  });

  test('typing ends with the message, when told, and by itself', async () => {
    await connect();
    await row();
    const start = () => socket.receive('typing', { conversationId: 'c1', userId: 'peer', isTyping: true });
    await start();
    expect(screen.getByText('typing…')).toBeInTheDocument();
    await socket.receive('message:new', { message: message() });
    expect(screen.queryByText('typing…')).toBeNull();
    await start();
    await socket.receive('typing', { conversationId: 'c1', userId: 'peer', isTyping: false });
    expect(screen.queryByText('typing…')).toBeNull();
    vi.useFakeTimers();
    await start();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.queryByText('typing…')).toBeNull();
  });

  test('conflict: a message delivered twice is shown once', async () => {
    await open();
    const incoming = message({ id: 'm2', body: 'Again', createdAt: '2026-01-05T10:01:00.000Z' });
    await socket.receive('message:new', { message: incoming });
    await socket.receive('message:new', { message: incoming });
    expect(pane().getAllByText('Again')).toHaveLength(1);
  });

  test('receipts update the sent status and clear the unread count', async () => {
    page = { messages: [message(), message({ id: 'm2', senderId: 'me', body: 'Mine' })], hasMore: false };
    conversations = [conversation({ unreadCount: 2 })];
    await open();
    const at = '2026-01-05T10:00:00.000Z';
    await socket.receive('conversation:receipt', { conversationId: 'c1', userId: 'peer', lastDeliveredAt: at, lastReadAt: at });
    expect(pane().getByRole('img', { name: 'Read' })).toBeInTheDocument();
    expect(list().getByLabelText('2 unread')).toBeInTheDocument();
    await socket.receive('conversation:receipt', { conversationId: 'c1', userId: 'me', lastDeliveredAt: at, lastReadAt: at });
    expect(list().queryByLabelText('2 unread')).toBeNull();
  });

  test('conflict: an own receipt older than the last message keeps the unread count', async () => {
    conversations = [conversation({ unreadCount: 2 })];
    await connect();
    await row();
    await socket.receive('conversation:receipt', { conversationId: 'c1', userId: 'me', lastDeliveredAt: null, lastReadAt: '2026-01-05T09:00:00.000Z' });
    await socket.receive('conversation:receipt', { conversationId: 'other', userId: 'me', lastDeliveredAt: null, lastReadAt: '2027-01-01T00:00:00.000Z' });
    expect(screen.getByLabelText('2 unread')).toBeInTheDocument();
  });

  test('conflict: messages are not marked as read while the window is in the background', async () => {
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    await open();
    act(() => { window.dispatchEvent(new Event('blur')); });
    socket.emit.mockClear();
    await socket.receive('message:new', { message: message({ id: 'm2', createdAt: '2026-01-05T10:01:00.000Z' }) });
    expect(socket.emit).not.toHaveBeenCalledWith('conversation:read', expect.anything());
    hasFocus.mockReturnValue(true);
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(socket.emit).toHaveBeenCalledWith('conversation:read', { conversationId: 'c1', messageId: 'm2' });
    hasFocus.mockRestore();
  });

  test('own typing is sent only while connected', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'a' } });
    expect(socket.emit).toHaveBeenCalledWith('typing', { conversationId: 'c1', isTyping: true });
    await socket.receive('disconnect');
    socket.emit.mockClear();
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: '' } });
    expect(socket.emit).not.toHaveBeenCalled();
  });
});

test('going back closes the conversation', async () => {
  await open();
  fireEvent.click(screen.getByLabelText('Back to chats'));
  expect(screen.getByText('Select a conversation')).toBeInTheDocument();
});

describe('groups', () => {
  const groupPane = () => screen.findByRole('region', { name: 'Chat with Team' });
  beforeEach(() => {
    routes['GET /api/chat/contacts?search='] = () => ({ contacts: [peer, { ...peer, id: 'quinn', displayName: 'Quinn' }, { ...peer, id: 'ray', displayName: 'Ray' }] });
    routes[`GET ${listPath}/g1/messages`] = () => ({ messages: [], hasMore: false });
  });
  async function openInfo(group = groupConversation()) {
    conversations = [group];
    await connect();
    fireEvent.click(await screen.findByRole('button', { name: /^Team/ }));
    await groupPane();
    fireEvent.click(screen.getByRole('button', { name: 'Group info' }));
  }
  const click = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

  test('a new group is created with the chosen people and opened', async () => {
    routes['POST /api/chat/groups'] = () => ({ conversation: groupConversation() });
    await connect();
    await row();
    await click('New group');
    expect(screen.getByRole('button', { name: 'Create group' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Group name'), { target: { value: 'Team' } });
    for (const name of ['Pat Peer', 'Ray', 'Quinn', 'Ray']) fireEvent.click(await screen.findByRole('checkbox', { name }));
    expect(screen.getByText('Selected: Pat Peer, Quinn')).toBeInTheDocument();
    await click('Create group');
    expect(bodyOf('POST', '/api/chat/groups')).toEqual({ name: 'Team', memberIds: ['peer', 'quinn'] });
    await groupPane();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('conflict: a refused group keeps the form open', async () => {
    routes['POST /api/chat/groups'] = () => { throw conflict('Someone you selected is not available for chat.'); };
    await connect();
    await click('New group');
    fireEvent.change(screen.getByLabelText('Group name'), { target: { value: 'Team' } });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Ray' }));
    await click('Create group');
    expect(notify).toHaveBeenCalledWith('error', 'Someone you selected is not available for chat.');
    expect(screen.getByRole('button', { name: 'Create group' })).toBeEnabled();
  });

  test('an admin can rename, promote, add and remove', async () => {
    const path = '/api/chat/groups/g1';
    for (const key of [`PATCH ${path}`, `PATCH ${path}/members/peer`, `POST ${path}/members`, `DELETE ${path}/members/quinn`]) routes[key] = () => undefined;
    await openInfo();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Group name'), { target: { value: 'New name' } });
    await click('Save');
    expect(bodyOf('PATCH', path)).toEqual({ name: 'New name' });
    await click('Make Pat Peer admin');
    expect(bodyOf('PATCH', `${path}/members/peer`)).toEqual({ isAdmin: true });

    await click('Add members');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Ray' }));
    expect(screen.queryByRole('checkbox', { name: 'Quinn' })).toBeNull(); // already in the group
    await click('Add');
    expect(bodyOf('POST', `${path}/members`)).toEqual({ userIds: ['ray'] });

    await click('Remove Quinn');
    expect(callsTo('DELETE', `${path}/members/quinn`)).toHaveLength(0);
    await click('Remove');
    expect(callsTo('DELETE', `${path}/members/quinn`)).toHaveLength(1);
  });

  test('a member who is not an admin can only leave', async () => {
    routes['DELETE /api/chat/groups/g1/members/me'] = () => undefined;
    await openInfo(groupConversation({ group: { name: 'Team', members: [groupMember('me', 'Mia'), groupMember('peer', 'Pat Peer', { isAdmin: true })] } }));
    expect(screen.getByText('Admin')).toBeInTheDocument();
    for (const name of ['Save', 'Add members', 'Remove Pat Peer', 'Dismiss Pat Peer as admin']) expect(screen.queryByRole('button', { name })).toBeNull();
    await click('Leave group');
    await click('Leave group');
    expect(callsTo('DELETE', '/api/chat/groups/g1/members/me')).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a group closes when the user is removed from it', async () => {
    await openInfo();
    conversations = [];
    await socket.receive('conversation:updated', { conversationId: 'g1' });
    expect(await screen.findByText('Select a conversation')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('typing shows the latest person until that person stops', async () => {
    conversations = [groupConversation()];
    await connect();
    await screen.findByText('Team');
    const typing = (userId: string, isTyping: boolean) => socket.receive('typing', { conversationId: 'g1', userId, isTyping });
    await typing('peer', true);
    await typing('quinn', true);
    await typing('peer', false);
    expect(screen.getByText('Quinn is typing…')).toBeInTheDocument();
    await typing('quinn', false);
    expect(screen.queryByText(/typing…/)).toBeNull();
  });
});

describe('sending files', () => {
  const uploads = () => auth.request.mock.calls.filter(([url]) => url.includes('/attachments?clientId='));
  const file = (name: string) => new File(['x'], name);
  async function sendFiles(...files: File[]) {
    fireEvent.change(screen.getByLabelText('Choose files to send'), { target: { files } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send' })); });
  }
  const answerUploads = (reply: (clientId: string, name: string) => unknown) => auth.request.mockImplementation(async (path: string, init?: { data?: FormData }) => {
    if (path.includes('/attachments?')) return reply(path.split('clientId=')[1], (init!.data!.get('file') as File).name);
    return path === listPath ? { conversations } : page;
  });
  const stored = (clientId: string, name: string) => ({
    message: message({ id: name, clientId, senderId: 'me', body: '', attachment: { name, mimeType: 'application/zip', sizeBytes: 1 } }),
  });

  test('sends each file as its own message, one after the other', async () => {
    await open();
    const first = deferred<object>();
    answerUploads((clientId, name) => (name === 'a.zip' ? first.promise.then(() => stored(clientId, name)) : stored(clientId, name)));
    await sendFiles(file('a.zip'), file('b.zip'));
    expect(uploads()).toHaveLength(1);
    expect(pane().getByRole('img', { name: 'Sending' })).toBeInTheDocument();
    await act(async () => { first.resolve({}); });
    expect(uploads()).toHaveLength(2);
    expect(pane().getByRole('button', { name: 'Download a.zip' })).toBeEnabled();
    expect(pane().getByRole('button', { name: 'Download b.zip' })).toBeEnabled();
  });

  test('conflict: a retry sends the same file with the same client id', async () => {
    await open();
    answerUploads(() => { throw conflict('Busy.'); });
    await sendFiles(file('a.zip'));
    expect(notify).toHaveBeenCalledWith('error', 'Busy.');
    answerUploads(stored);
    await act(async () => { fireEvent.click(pane().getByRole('button', { name: /Retry/ })); });
    const [failed, retried] = uploads();
    expect(retried[0]).toBe(failed[0]);
    expect(pane().getAllByRole('button', { name: 'Download a.zip' })).toHaveLength(1);
    expect(pane().queryByText(/Not sent/)).toBeNull();
  });
});

describe('changed messages', () => {
  test('are updated live, also where they are quoted', async () => {
    page = { messages: [message(), message({ id: 'm2', body: 'Answer', replyTo: { id: 'm1', senderId: 'peer', body: 'Hello' } })], hasMore: false };
    await connect();
    fireEvent.click(await row());
    await pane().findByText('Answer');
    await socket.receive('message:updated', { message: message({ body: 'Hello again', editedAt: 'x' }) });
    expect(pane().getAllByText('Hello again')).toHaveLength(2);
    await socket.receive('message:updated', { message: message({ body: '', deletedAt: 'x' }) });
    expect(pane().getAllByText('This message was deleted')).toHaveLength(2);
    expect(pane().getByText('Answer')).toBeInTheDocument();
  });

  test('last seen follows the presence event', async () => {
    await open();
    await socket.receive('presence', { userId: 'peer', online: false, lastSeenAt: new Date().toISOString() });
    expect(pane().getByText(/^Last seen today/)).toBeInTheDocument();
  });

  test('a reply is sent with the id of the original', async () => {
    socket.emitWithAck.mockReturnValue(new Promise(() => undefined));
    await open();
    fireEvent.click(pane().getByRole('button', { name: 'Message options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    await send('Answer');
    expect(socket.emitWithAck.mock.calls[0][1]).toMatchObject({ body: 'Answer', replyToId: 'm1' });
    expect(pane().getByRole('button', { name: 'Show the original message' })).toHaveTextContent('Hello');
  });

  test('deleting for me removes the message here', async () => {
    routes[`DELETE ${messagesPath}/m1?for=me`] = () => undefined;
    await open();
    fireEvent.click(pane().getByRole('button', { name: 'Message options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Delete for me' })); });
    expect(pane().queryByText('Hello')).toBeNull();
  });

  test('older pages are loaded until the searched message is there', async () => {
    page = { messages: [message()], hasMore: true };
    const older = (id: string, before: string, hasMore: boolean, day: number) => {
      routes[`GET ${messagesPath}?before=${before}&limit=100`] = () => ({ messages: [message({ id, body: id, createdAt: `2026-01-0${day}T10:00:00.000Z` })], hasMore });
    };
    older('m0', 'm1', true, 4);
    older('target', 'm0', false, 3);
    routes[`GET ${listPath}/c1/search?q=t`] = () => ({ messages: [message({ id: 'target', body: 'Found it' }), message({ id: 'gone', body: 'Gone' })] });
    await open();
    fireEvent.click(pane().getByRole('button', { name: 'Search in chat' }));
    fireEvent.change(screen.getByLabelText('Search messages'), { target: { value: 't' } });
    fireEvent.click(await screen.findByRole('button', { name: /Found it/ }));
    expect(await pane().findByText('target')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Gone/ }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'This message is no longer available.'));
  });
});
