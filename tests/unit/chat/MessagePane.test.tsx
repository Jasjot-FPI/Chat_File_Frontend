import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { MessagePane } from '../../../components/chat/MessagePane';
import { conflict, conversation, deferred, groupConversation, groupMember, message, peer } from '../helpers/fixtures';
import { answer, auth, bodyOf, callsTo, resetAuth } from '../helpers/auth-mock';
import { notify } from '../helpers/toast-mock';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));

const handlers = { onBack: vi.fn(), onCall: vi.fn(), onChanged: vi.fn(), onHidden: vi.fn(), onLoadUntil: vi.fn(), onLoadOlder: vi.fn(), onRetry: vi.fn(), onSend: vi.fn(), onSendFiles: vi.fn(), onShowGroup: vi.fn(), onTyping: vi.fn() };
type Props = React.ComponentProps<typeof MessagePane>;
const pane = (props: Partial<Props> = {}) => (
  <MessagePane canCall connected conversation={conversation()} conversations={[conversation(), groupConversation()]} hasMore={false} messages={[]} online={false} userId="me" {...handlers} {...props} />
);
const input = () => screen.getByLabelText('Message');
const type = (value: string) => fireEvent.change(input(), { target: { value } });
const mine = (overrides = {}) => message({ senderId: 'me', clientId: 'client', ...overrides });

beforeEach(() => { vi.useFakeTimers(); resetAuth(); });

describe('sending', () => {
  test('trims the text, sends it on Enter and clears the box', () => {
    render(pane());
    type('  Hi  ');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(handlers.onSend).toHaveBeenCalledWith('Hi', undefined);
    expect(input()).toHaveValue('');
  });
  test('the button sends too', () => {
    render(pane());
    type('Hi');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(handlers.onSend).toHaveBeenCalledWith('Hi', undefined);
  });
  test('Shift+Enter, input composition and blank text do not send', () => {
    render(pane());
    type('Hi');
    fireEvent.keyDown(input(), { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });
    type('   ');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(handlers.onSend).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Record a voice message' })).toBeInTheDocument();
  });
  test('conflict: nothing is sent, and the draft is kept, while messages load', () => {
    render(pane({ messages: null }));
    type('Hi');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(handlers.onSend).not.toHaveBeenCalled();
    expect(input()).toHaveValue('Hi');
  });
  test('conflict: a peer who became unavailable cannot be written to', () => {
    const { rerender } = render(pane());
    rerender(pane({ conversation: conversation({ peer: { ...peer, available: false } }) }));
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(screen.getByText(/can’t receive messages right now/)).toBeInTheDocument();
  });
  test('a failed message can be retried', () => {
    const failed = mine({ state: 'failed' });
    render(pane({ messages: [failed] }));
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    expect(handlers.onRetry).toHaveBeenCalledWith(failed);
  });
});

describe('typing signal', () => {
  test('is sent once per interval and stops when idle', () => {
    render(pane());
    type('a');
    type('ab');
    expect(handlers.onTyping.mock.calls).toEqual([[true]]);
    act(() => { vi.advanceTimersByTime(2500); });
    expect(handlers.onTyping.mock.calls).toEqual([[true], [false]]);
  });
  test('stops when the text is cleared or sent, and only once', () => {
    render(pane());
    type('a');
    type('');
    type('b');
    fireEvent.keyDown(input(), { key: 'Enter' });
    act(() => { vi.advanceTimersByTime(5000); });
    expect(handlers.onTyping.mock.calls).toEqual([[true], [false], [true], [false]]);
  });
});

describe('messages', () => {
  test('show loading and empty states', () => {
    const { rerender } = render(pane({ messages: null }));
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(pane());
    expect(screen.getByText('Say hello to Pat Peer.')).toBeInTheDocument();
  });

  test('have one heading per day', () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12));
    const on = (day: number, id: string) => message({ id, createdAt: new Date(2026, 0, day, 9).toISOString() });
    render(pane({ messages: [on(14, 'a'), on(14, 'b'), on(15, 'c')] }));
    expect(screen.getAllByText('Yesterday')).toHaveLength(1);
    expect(screen.getAllByText('Today')).toHaveLength(1);
  });

  const sentAt = '2026-01-05T10:00:00.000Z';
  const before = '2026-01-05T09:59:59.999Z';
  test.each([
    ['Sending', { state: 'sending' }, { peerReadAt: sentAt }],
    ['Sent', {}, {}],
    ['Sent', {}, { peerReadAt: before, peerDeliveredAt: before }],
    ['Delivered', {}, { peerDeliveredAt: sentAt, peerReadAt: before }],
    ['Read', {}, { peerDeliveredAt: sentAt, peerReadAt: sentAt }],
  ])('own messages show %s (%j, %j)', (label, own, receipts) => {
    render(pane({ messages: [mine(own)], conversation: conversation(receipts) }));
    expect(screen.getByRole('img', { name: label })).toBeInTheDocument();
  });

  test('received messages have no status', () => {
    render(pane({ messages: [message()] }));
    expect(screen.queryByRole('img')).toBeNull();
  });

  test('conflict: older messages cannot be requested twice at once', async () => {
    const load = deferred<void>();
    handlers.onLoadOlder.mockReturnValueOnce(load.promise);
    render(pane({ hasMore: true, messages: [message()] }));
    fireEvent.click(screen.getByRole('button', { name: 'Load older messages' }));
    fireEvent.click(screen.getByRole('button', { name: 'Loading…' }));
    expect(handlers.onLoadOlder).toHaveBeenCalledTimes(1);
    await act(async () => { load.resolve(); });
    expect(screen.getByRole('button', { name: 'Load older messages' })).toBeEnabled();
  });
});

test('the header shows presence, typing and connection', () => {
  const { rerender } = render(pane());
  expect(screen.getByText('Offline')).toBeInTheDocument();
  rerender(pane({ online: true }));
  expect(screen.getByText('Online')).toBeInTheDocument();
  rerender(pane({ online: true, typing: 'peer', connected: false }));
  expect(screen.getByText('typing…')).toBeInTheDocument();
  expect(screen.getByText('Reconnecting…')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Back to chats'));
  expect(handlers.onBack).toHaveBeenCalledTimes(1);
});

test('a group shows its members, and each sender once in a row', () => {
  const from = (id: string, senderId: string, displayName: string) => message({ id, senderId, sender: { displayName } });
  render(pane({
    conversation: groupConversation({ group: { name: 'Team', members: [groupMember('me', 'Mia'), groupMember('peer', 'Pat Peer')] } }),
    messages: [from('1', 'peer', 'Pat Peer'), from('2', 'peer', 'Pat Peer'), from('3', 'me', 'Mia'), from('4', 'gone', 'Former Member')],
  }));
  expect(screen.getByText('You, Pat Peer')).toBeInTheDocument();
  expect(screen.getAllByText('Pat Peer')).toHaveLength(1);
  expect(screen.queryByText('Mia')).toBeNull();
  expect(screen.getByText('Former Member')).toBeInTheDocument();
  expect(screen.getByLabelText('Message')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Group info' }));
  expect(handlers.onShowGroup).toHaveBeenCalledTimes(1);
});

describe('emojis', () => {
  const button = () => screen.getByRole('button', { name: 'Emojis' });
  const pick = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  test('are inserted at the cursor, several in a row', () => {
    render(pane());
    type('Hi there');
    (input() as HTMLTextAreaElement).setSelectionRange(2, 2);
    fireEvent.click(button());
    pick(/^😂/);
    act(() => { vi.advanceTimersByTime(20); });
    pick(/^😀/);
    expect(input()).toHaveValue('Hi😂😀 there');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(handlers.onSend).toHaveBeenCalledWith('Hi😂😀 there', undefined);
    expect(screen.queryByRole('dialog', { name: 'Emojis' })).toBeNull();
  });
  test('can be searched and browsed by group', () => {
    render(pane());
    fireEvent.click(button());
    fireEvent.click(screen.getByRole('tab', { name: 'Food' }));
    pick(/^🍕/);
    fireEvent.change(screen.getByLabelText('Search emojis'), { target: { value: 'birth' } });
    expect(screen.queryByRole('tab')).toBeNull();
    pick(/^🎂/);
    expect(input()).toHaveValue('🍕🎂');
    fireEvent.change(screen.getByLabelText('Search emojis'), { target: { value: 'zzz' } });
    expect(screen.getByText('No emojis found.')).toBeInTheDocument();
  });
  test('close with Escape, a click outside or the same button', () => {
    render(pane());
    const isOpen = () => screen.queryByRole('dialog', { name: 'Emojis' }) !== null;
    for (const close of [
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      () => fireEvent.pointerDown(input()),
      () => { fireEvent.pointerDown(button()); fireEvent.click(button()); },
    ]) {
      fireEvent.click(button());
      fireEvent.pointerDown(screen.getByLabelText('Search emojis'));
      expect(isOpen()).toBe(true);
      close();
      expect(isOpen()).toBe(false);
    }
  });
  test('do not make a message longer than allowed', () => {
    render(pane());
    type('x'.repeat(4000));
    fireEvent.click(button());
    pick(/^😀/);
    expect(input()).toHaveValue('x'.repeat(4000));
  });
});

describe('files', () => {
  const choose = (...files: File[]) => fireEvent.change(screen.getByLabelText('Choose files to send'), { target: { files } });
  const plan = new File(['plan'], 'plan.zip');
  const photo = new File(['photo'], 'photo.png', { type: 'image/png' });
  const attachment = { name: 'plan.zip', mimeType: 'application/zip', sizeBytes: 2048 };

  test('are listed first, can be removed, and are sent with the text', () => {
    render(pane());
    const open = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Add files' }));
    expect(open).toHaveBeenCalledTimes(1);
    open.mockRestore();
    choose(plan, photo);
    choose(new File(['x'], 'wrong.txt'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove wrong.txt' }));
    expect(handlers.onSendFiles).not.toHaveBeenCalled();
    type('Look');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(handlers.onSend).toHaveBeenCalledWith('Look', undefined);
    expect(handlers.onSendFiles).toHaveBeenCalledWith([plan, photo], undefined);
    expect(screen.queryByRole('list', { name: 'Files to send' })).toBeNull();
  });
  test('can be sent without text', () => {
    render(pane());
    choose(plan);
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(handlers.onSendFiles).toHaveBeenCalledWith([plan], undefined);
    expect(handlers.onSend).not.toHaveBeenCalled();
  });
  test('over 25 MB are refused by name', () => {
    render(pane());
    const big = new File([''], 'big.mp4');
    Object.defineProperty(big, 'size', { value: 25 * 1024 * 1024 + 1 });
    choose(big, plan);
    expect(notify).toHaveBeenCalledWith('error', 'big.mp4: files can be at most 25 MB.');
    expect(within(screen.getByRole('list', { name: 'Files to send' })).getAllByRole('listitem')).toHaveLength(1);
  });
  test('download with a click, and errors are shown', async () => {
    const save = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    auth.requestBlob.mockResolvedValueOnce(new Blob(['x'])).mockRejectedValueOnce(new Error());
    render(pane({ messages: [message({ body: '', attachment })] }));
    const button = screen.getByRole('button', { name: 'Download plan.zip' });
    await act(async () => { fireEvent.click(button); });
    expect(auth.requestBlob).toHaveBeenCalledWith('/api/chat/conversations/c1/messages/m1/attachment');
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => { fireEvent.click(button); });
    expect(notify).toHaveBeenCalledWith('error', 'Could not download the file.');
    save.mockRestore();
  });
  test('images are shown and can be enlarged', async () => {
    auth.requestBlob.mockResolvedValue(new Blob(['x']));
    render(pane({ messages: [message({ body: '', attachment: { ...attachment, name: 'photo.png', mimeType: 'image/png' } })] }));
    await act(async () => undefined);
    expect(screen.getByRole('img', { name: 'photo.png' })).toHaveAttribute('src', 'blob:test');
    fireEvent.click(screen.getByRole('button', { name: 'Open photo.png' }));
    expect(screen.getByRole('dialog', { name: 'photo.png' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  test('an image that does not load stays a download', async () => {
    auth.requestBlob.mockRejectedValue(new Error());
    render(pane({ messages: [message({ body: '', attachment: { ...attachment, mimeType: 'image/png' } })] }));
    await act(async () => undefined);
    expect(screen.getByRole('button', { name: 'Download plan.zip' })).toBeEnabled();
  });
  test('cannot be downloaded before they are sent', () => {
    render(pane({ messages: [mine({ body: '', attachment: { ...attachment, mimeType: 'image/png' }, state: 'sending' })] }));
    expect(screen.getByRole('button', { name: 'Download plan.zip' })).toBeDisabled();
    expect(auth.requestBlob).not.toHaveBeenCalled();
  });
});

describe('message options', () => {
  const path = '/api/chat/conversations/c1/messages/m1';
  const recent = (overrides = {}) => mine({ createdAt: new Date().toISOString(), ...overrides });
  const click = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
  const openMenu = () => click('Message options');
  const options = () => within(screen.getByRole('dialog', { name: 'Message options' })).getAllByRole('button').map((button) => button.textContent).slice(6);

  test('depend on the message', async () => {
    const { rerender } = render(pane({ messages: [recent()] }));
    const expectOptions = async (messages: ReturnType<typeof message>[], expected: string[]) => {
      rerender(pane({ messages }));
      await openMenu();
      expect(options()).toEqual(expected);
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
    };
    await expectOptions([recent()], ['Reply', 'Copy', 'Edit', 'Forward', 'Delete']);
    await expectOptions([mine({ createdAt: new Date(Date.now() - 16 * 60_000).toISOString() })], ['Reply', 'Copy', 'Forward', 'Delete']);
    await expectOptions([recent({ isForwarded: true })], ['Reply', 'Copy', 'Forward', 'Delete']);
    await expectOptions([message()], ['Reply', 'Copy', 'Forward', 'Delete']);
    await expectOptions([message({ body: '', attachment: { name: 'a.zip', mimeType: 'application/zip', sizeBytes: 1 } })], ['Reply', 'Forward', 'Delete']);
    rerender(pane({ messages: [recent({ state: 'sending' })] }));
    expect(screen.queryByRole('button', { name: 'Message options' })).toBeNull();
  });

  test('reply: the next message refers to it, and it can be cancelled', async () => {
    const original = message();
    render(pane({ messages: [original] }));
    await openMenu();
    await click('Reply');
    await click('Cancel reply');
    await openMenu();
    await click('Reply');
    expect(input()).toHaveFocus();
    type('Answer');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(handlers.onSend).toHaveBeenCalledWith('Answer', original);
    expect(screen.queryByRole('button', { name: 'Cancel reply' })).toBeNull();
  });

  test('edit: starts with the text, saves the change and skips an unchanged text', async () => {
    const changed = recent({ body: 'Changed' });
    answer({ [`PATCH ${path}`]: () => ({ message: changed }) });
    render(pane({ messages: [recent()] }));
    const edit = async (text: string) => {
      await openMenu();
      await click('Edit');
      expect(input()).toHaveValue('Hello');
      type(text);
      await act(async () => { fireEvent.keyDown(input(), { key: 'Enter' }); });
      expect(input()).toHaveValue('');
    };
    await edit('Hello ');
    expect(auth.request).not.toHaveBeenCalled();
    await edit('Changed');
    expect(bodyOf('PATCH', path)).toEqual({ body: 'Changed' });
    expect(handlers.onChanged).toHaveBeenCalledWith(changed);
    expect(handlers.onSend).not.toHaveBeenCalled();
  });

  test('react: chooses, and removes the own reaction', async () => {
    answer({ [`PUT ${path}/reaction`]: () => ({ message: message() }) });
    const reactions = [{ userId: 'me', emoji: '👍', user: { displayName: 'Mia' } }, { userId: 'peer', emoji: '👍', user: { displayName: 'Pat' } }];
    render(pane({ messages: [message({ reactions })] }));
    expect(screen.getByRole('button', { name: '👍 You, Pat' })).toHaveTextContent('👍2');
    await openMenu();
    await click('React with 😂');
    expect(bodyOf('PUT', `${path}/reaction`)).toEqual({ emoji: '😂' });
    await click('👍 You, Pat');
    expect(bodyOf('PUT', `${path}/reaction`)).toEqual({ emoji: null });
  });

  test('delete: for everyone only with own messages or as a group admin', async () => {
    answer({ [`DELETE ${path}?for=everyone`]: () => undefined, [`DELETE ${path}?for=me`]: () => undefined });
    const { rerender } = render(pane({ messages: [recent()] }));
    await openMenu();
    await click('Delete');
    await click('Delete for everyone');
    expect(handlers.onChanged).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1', body: '', deletedAt: expect.any(String) }));
    rerender(pane({ messages: [message()] }));
    await openMenu();
    await click('Delete');
    expect(screen.queryByRole('button', { name: 'Delete for everyone' })).toBeNull();
    await click('Delete for me');
    expect(handlers.onHidden).toHaveBeenCalledWith('m1');
    rerender(pane({ messages: [message()], conversation: groupConversation() }));
    await openMenu();
    await click('Delete');
    expect(screen.getByRole('button', { name: 'Delete for everyone' })).toBeInTheDocument();
  });

  test('conflict: a refused change is shown and nothing changes', async () => {
    auth.request.mockRejectedValue(conflict('This message was deleted.'));
    render(pane({ messages: [recent()] }));
    await openMenu();
    await click('React with 👍');
    await openMenu();
    await click('Delete');
    await click('Delete for me');
    expect(notify.mock.calls).toEqual([['error', 'This message was deleted.'], ['error', 'This message was deleted.']]);
    expect(handlers.onChanged).not.toHaveBeenCalled();
    expect(handlers.onHidden).not.toHaveBeenCalled();
  });

  test('forward: to several chats, and reports the ones that failed', async () => {
    answer({ [`POST ${path}/forward`]: () => ({ sent: 1, failed: 1 }) });
    render(pane({ messages: [message()] }));
    await openMenu();
    await click('Forward');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pat Peer' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Team' }));
    await click('Forward');
    expect(bodyOf('POST', `${path}/forward`)).toEqual({ conversationIds: ['c1', 'g1'] });
    expect(notify).toHaveBeenCalledWith('error', 'Could not forward to 1 of 2 chats.');
  });

  test('copy works without the clipboard API too', async () => {
    const execCommand = vi.fn(() => true);
    Object.assign(document, { execCommand });
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: undefined } }));
    render(pane({ messages: [message()] }));
    await openMenu();
    await click('Copy');
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(notify).toHaveBeenCalledWith('success', 'Message copied.');
    vi.unstubAllGlobals();
  });

  test('info: shows who has read a group message', async () => {
    const createdAt = new Date().toISOString();
    const members = [groupMember('me', 'Mia'), groupMember('a', 'Ann', { lastDeliveredAt: createdAt, lastReadAt: createdAt }), groupMember('b', 'Ben', { lastDeliveredAt: createdAt }), groupMember('c', 'Cem')];
    render(pane({ conversation: groupConversation({ group: { name: 'Team', members } }), messages: [recent({ createdAt })] }));
    await openMenu();
    await click('Message info');
    expect(screen.getAllByRole('listitem').slice(-3).map((row) => row.textContent)).toEqual(['AAnnRead', 'BBenDelivered', 'CCemNot delivered']);
  });
});

describe('showing messages', () => {
  test('deleted, edited and forwarded messages say so, and links can be opened', () => {
    render(pane({ messages: [
      mine({ id: '1', clientId: '1', body: '', deletedAt: 'x' }), message({ id: '2', body: '', deletedAt: 'x' }),
      message({ id: '3', body: 'See https://example.test/a?b=1.', editedAt: 'x', isForwarded: true }),
    ] }));
    expect(screen.getByText('You deleted this message')).toBeInTheDocument();
    expect(screen.getByText('This message was deleted')).toBeInTheDocument();
    expect(screen.getByText(/^Edited/)).toBeInTheDocument();
    expect(screen.getByText('Forwarded')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://example.test/a?b=1');
  });

  test('a quote leads to the original, or says that it is gone', async () => {
    const original = message({ id: 'old', body: 'Original' });
    render(pane({ messages: [original, message({ id: 'new', body: 'Answer', replyTo: { id: 'old', senderId: 'me', body: 'Original' } })] }));
    handlers.onLoadUntil.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const quote = screen.getByRole('button', { name: 'Show the original message' });
    expect(quote).toHaveTextContent('YouOriginal');
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    await act(async () => { fireEvent.click(quote); });
    expect(scroll).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(2000); });
    await act(async () => { fireEvent.click(quote); });
    expect(notify).toHaveBeenCalledWith('error', 'This message is no longer available.');
    scroll.mockRestore();
  });

  test('search finds messages on the server and shows them', async () => {
    answer({ 'GET /api/chat/conversations/c1/search?q=a%26b': () => ({ messages: [message({ id: 'found', body: 'a&b here' })] }) });
    handlers.onLoadUntil.mockResolvedValue(true);
    render(pane());
    fireEvent.click(screen.getByRole('button', { name: 'Search in chat' }));
    const query = (value: string) => fireEvent.change(screen.getByLabelText('Search messages'), { target: { value } });
    query('a&b');
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /a&b here/ })); });
    expect(handlers.onLoadUntil).toHaveBeenCalledWith('found');
    auth.request.mockRejectedValue(new Error());
    query('x');
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect(screen.getByText('Could not search.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close search' }));
    expect(screen.queryByLabelText('Search messages')).toBeNull();
  });

  test('audio and video are loaded only when played', async () => {
    auth.requestBlob.mockRejectedValueOnce(new Error()).mockResolvedValue(new Blob(['x']));
    render(pane({ messages: [message({ body: '', attachment: { name: 'Voice message.weba', mimeType: 'audio/webm', sizeBytes: 1 } })] }));
    expect(auth.requestBlob).not.toHaveBeenCalled();
    const play = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play Voice message.weba' })); });
    await play();
    expect(notify).toHaveBeenCalledWith('error', 'Could not play the file.');
    await play();
    expect(screen.getByLabelText('Voice message.weba')).toHaveAttribute('src', 'blob:test');
  });

  test('last seen, pinning and archiving are in the header', async () => {
    const path = '/api/chat/conversations/c1';
    answer({ [`PATCH ${path}`]: () => undefined });
    const { rerender } = render(pane({ conversation: conversation({ peer: { ...peer, lastSeenAt: new Date().toISOString() } }) }));
    expect(screen.getByText(/^Last seen today at /)).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pin chat' })); });
    rerender(pane({ conversation: conversation({ pinned: true, archived: true }) }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Unpin chat' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Unarchive chat' })); });
    expect(callsTo('PATCH', path).map(([, init]) => init.data)).toEqual([{ pinned: true }, { pinned: false }, { archived: false }]);
  });
});

describe('voice messages', () => {
  const stop = vi.fn();
  class Recorder extends EventTarget {
    static isTypeSupported = (type: string) => type === 'audio/webm';
    state = 'inactive';
    mimeType = 'audio/webm;codecs=opus';
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; this.dispatchEvent(Object.assign(new Event('dataavailable'), { data: new Blob(['voice']) })); }
  }
  const microphone = (getUserMedia: () => Promise<unknown>) => {
    vi.stubGlobal('MediaRecorder', Recorder);
    vi.stubGlobal('navigator', Object.create(navigator, { mediaDevices: { value: { getUserMedia } } }));
  };
  const record = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Record a voice message' })); });
  afterEach(() => { vi.unstubAllGlobals(); });

  test('are recorded and sent as a file, or cancelled', async () => {
    microphone(async () => ({ getTracks: () => [{ stop }] }));
    render(pane());
    await record();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.getByRole('timer')).toHaveTextContent('Recording 0:05');
    fireEvent.click(screen.getByRole('button', { name: 'Send voice message' }));
    const [[file]] = handlers.onSendFiles.mock.calls[0];
    expect([file.name, file.type]).toEqual(['Voice message.weba', 'audio/webm']);
    await record();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel recording' }));
    expect(handlers.onSendFiles).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(2);
    expect(input()).toBeInTheDocument();
  });

  test('explain why the microphone is not available', async () => {
    render(pane());
    await record();
    expect(notify).toHaveBeenCalledWith('error', 'Voice messages only work on HTTPS or localhost.');
    microphone(async () => { throw new Error('denied'); });
    await record();
    expect(notify).toHaveBeenCalledWith('error', 'Allow the microphone in your browser to record a voice message.');
    expect(input()).toBeInTheDocument();
  });
});

test('people and groups can be called, an unavailable person cannot', () => {
  const { rerender } = render(pane());
  fireEvent.click(screen.getByRole('button', { name: 'Voice call' }));
  fireEvent.click(screen.getByRole('button', { name: 'Video call' }));
  expect(handlers.onCall.mock.calls).toEqual([[false], [true]]);
  rerender(pane({ canCall: false }));
  expect(screen.getByRole('button', { name: 'Voice call' })).toBeDisabled();
  rerender(pane({ conversation: groupConversation() }));
  expect(screen.getByRole('button', { name: 'Voice call' })).toBeEnabled();
  rerender(pane({ conversation: conversation({ peer: { ...peer, available: false } }) }));
  expect(screen.queryByRole('button', { name: 'Voice call' })).toBeNull();
});

test('an ongoing group call can be joined', () => {
  const { rerender } = render(pane({ conversation: groupConversation(), ongoingCall: { video: true, count: 3 } }));
  expect(screen.getByText('Group video call · 3 people')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Join' }));
  expect(handlers.onCall).toHaveBeenCalledWith(true);
  rerender(pane({ conversation: groupConversation(), ongoingCall: { video: false, count: 1 } }));
  expect(screen.getByText('Group voice call · 1 person')).toBeInTheDocument();
  rerender(pane({ conversation: groupConversation() }));
  expect(screen.queryByRole('button', { name: 'Join' })).toBeNull();
});
