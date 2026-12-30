import { expect, test } from 'vitest';
import { applyReceipt, mergeConversations, mergeMessages, messageStatus, withMember } from '../../../components/chat/functions';
import { conversation, message } from '../helpers/fixtures';

const at = (minute: number) => `2026-01-05T10:0${minute}:00.000Z`;
const ids = (messages: { id: string }[]) => messages.map(({ id }) => id);

test('sorts by time, then by id', () => {
  const merged = mergeMessages([message({ id: 'c', createdAt: at(2) })], [message({ id: 'b', createdAt: at(1) }), message({ id: 'a', createdAt: at(1) })]);
  expect(ids(merged)).toEqual(['a', 'b', 'c']);
});

test('conflict: the incoming copy of a known message wins', () => {
  expect(mergeMessages([message({ body: 'old' })], [message({ body: 'new' })])).toEqual([message({ body: 'new' })]);
});

test('conflict: a confirmed message replaces the local copy with the same client id', () => {
  const local = message({ id: 'client', clientId: 'client', state: 'sending' });
  const confirmed = message({ id: 'server', clientId: 'client' });
  expect(mergeMessages([local], [confirmed])).toEqual([confirmed]);
});

test('conflict: messages without a client id are never mistaken for each other', () => {
  expect(ids(mergeMessages([message({ id: 'a' })], [message({ id: 'b' })]))).toEqual(['a', 'b']);
});

test('conflict: unconfirmed messages stay last even when the local clock is behind', () => {
  const local = message({ id: 'local', createdAt: at(0), state: 'failed' });
  expect(ids(mergeMessages([local], [message({ id: 'server', createdAt: at(5) })]))).toEqual(['server', 'local']);
});

test('does not change its arguments', () => {
  const current = [message({ id: 'b' })];
  mergeMessages(current, [message({ id: 'a' })]);
  expect(ids(current)).toEqual(['b']);
});

test('conflict: a chat without messages stays on top until the server lists it', () => {
  const fresh = conversation({ id: 'new', lastMessage: null });
  expect(ids(mergeConversations([fresh, conversation({ id: 'gone' })], [conversation()]))).toEqual(['new', 'c1']);
  expect(mergeConversations([fresh], [conversation({ id: 'new' })])).toEqual([conversation({ id: 'new' })]);
});

test('a receipt updates the peer, or clears the own unread count once everything is read', () => {
  const unread = conversation({ unreadCount: 2 });
  const receipt = { conversationId: 'c1', userId: 'peer', lastDeliveredAt: at(1), lastReadAt: at(1) };
  expect(applyReceipt(unread, receipt, 'me')).toMatchObject({ peerDeliveredAt: at(1), peerReadAt: at(1), unreadCount: 2 });
  expect(applyReceipt(unread, { ...receipt, userId: 'me' }, 'me').unreadCount).toBe(0);
  expect(applyReceipt(unread, { ...receipt, userId: 'me', lastReadAt: '2026-01-05T09:00:00.000Z' }, 'me')).toBe(unread);
  expect(applyReceipt(unread, { ...receipt, conversationId: 'other' }, 'me')).toBe(unread);
});

test('messageStatus reports the furthest confirmed step', () => {
  expect(messageStatus(message({ state: 'sending' }), conversation({ peerReadAt: at(5) }))).toBe('Sending');
  expect(messageStatus(message(), conversation())).toBe('Sent');
  expect(messageStatus(message(), conversation({ peerDeliveredAt: at(1) }))).toBe('Delivered');
  expect(messageStatus(message(), conversation({ peerDeliveredAt: at(1), peerReadAt: at(1) }))).toBe('Read');
});

test('withMember returns a changed copy', () => {
  const before = new Set(['a']);
  expect([[...withMember(before, 'b', true)], [...withMember(before, 'a', false)], [...before]]).toEqual([['a', 'b'], [], ['a']]);
});
