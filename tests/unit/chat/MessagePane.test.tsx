import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { MessagePane } from '../../../components/chat/MessagePane';
import { conversation, deferred, message } from '../helpers/fixtures';

const handlers = { onBack: vi.fn(), onLoadOlder: vi.fn(), onSend: vi.fn(), onTyping: vi.fn() };
type Props = React.ComponentProps<typeof MessagePane>;
const pane = (props: Partial<Props> = {}) => (
  <MessagePane connected conversation={conversation()} hasMore={false} messages={[]} online={false} typing={false} userId="me" {...handlers} {...props} />
);
const input = () => screen.getByLabelText('Message');
const type = (value: string) => fireEvent.change(input(), { target: { value } });
const mine = (overrides = {}) => message({ senderId: 'me', clientId: 'client', ...overrides });

beforeEach(() => { vi.useFakeTimers(); });

describe('sending', () => {
  test('trims the text, sends it on Enter and clears the box', () => {
    render(pane());
    type('  Hi  ');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(handlers.onSend).toHaveBeenCalledWith('Hi');
    expect(input()).toHaveValue('');
  });
  test('the button sends too', () => {
    render(pane());
    type('Hi');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(handlers.onSend).toHaveBeenCalledWith('Hi');
  });
  test('Shift+Enter, input composition and blank text do not send', () => {
    render(pane());
    type('Hi');
    fireEvent.keyDown(input(), { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });
    type('   ');
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(handlers.onSend).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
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
    rerender(pane({ conversation: conversation({ peer: { ...conversation().peer, available: false } }) }));
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(screen.getByText(/can’t receive messages right now/)).toBeInTheDocument();
  });
  test('conflict: retrying reuses the client id, so the message is not stored twice', () => {
    render(pane({ messages: [mine({ state: 'failed' })] }));
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    expect(handlers.onSend).toHaveBeenCalledWith('Hello', 'client');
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
  rerender(pane({ online: true, typing: true, connected: false }));
  expect(screen.getByText('typing…')).toBeInTheDocument();
  expect(screen.getByText('Reconnecting…')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Back to chats'));
  expect(handlers.onBack).toHaveBeenCalledTimes(1);
});
