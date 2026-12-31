import { expect, test } from 'vitest';
import { emojiGroups } from '../../../constants/emojis';
import { applyReceipt, findEmojis, insertText, lastMessageText, mergeConversations, mergeMessages, messageStatus, withMember } from '../../../components/chat/functions';
import { conversation, groupConversation, groupMember, message } from '../helpers/fixtures';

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

test('a group that the server no longer lists is dropped, even without messages', () => {
  expect(mergeConversations([groupConversation()], [conversation()])).toEqual([conversation()]);
});

test('a group message is read or delivered once that is true for every other member who can chat', () => {
  const status = (pat: object, quinn: object) => messageStatus(message({ senderId: 'me' }), groupConversation({
    group: { name: 'Team', members: [groupMember('me', 'Mia'), groupMember('peer', 'Pat', pat), groupMember('quinn', 'Quinn', quinn)] },
  }));
  const read = { lastDeliveredAt: at(1), lastReadAt: at(1) };
  expect(status(read, {})).toBe('Sent');
  expect(status(read, { lastDeliveredAt: at(1) })).toBe('Delivered');
  expect(status(read, read)).toBe('Read');
  expect(status(read, { available: false })).toBe('Read');
  const alone = groupConversation({ group: { name: 'Team', members: [groupMember('me', 'Mia')] } });
  expect(messageStatus(message({ senderId: 'me' }), alone)).toBe('Sent');
});

test('a receipt in a group updates only that member', () => {
  const receipt = { conversationId: 'g1', userId: 'quinn', lastDeliveredAt: at(1), lastReadAt: null };
  const members = applyReceipt(groupConversation(), receipt, 'me').group!.members;
  expect(members.map((member) => member.lastDeliveredAt)).toEqual([null, null, at(1)]);
});

test('the last message of a group names its sender', () => {
  const lastMessage = message({ sender: { displayName: 'Pat Peer' } });
  expect(lastMessageText(groupConversation({ lastMessage }), 'me')).toBe('Pat Peer: Hello');
  expect(lastMessageText(groupConversation({ lastMessage }), 'peer')).toBe('You: Hello');
  expect(lastMessageText(conversation({ lastMessage }), 'me')).toBe('Hello');
});

test('a file shows its name in the conversation list', () => {
  const lastMessage = message({ senderId: 'me', body: '', attachment: { name: 'plan.zip', mimeType: 'application/zip', sizeBytes: 1 } });
  expect(lastMessageText(conversation({ lastMessage }), 'me')).toBe('You: 📎 plan.zip');
});

test('text is inserted at the cursor or replaces the selection', () => {
  expect(insertText('ab', '😀', 1, 1)).toEqual({ text: 'a😀b', cursor: 3 });
  expect(insertText('abc', 'x', 0, 2)).toEqual({ text: 'xc', cursor: 1 });
});

test('emojis are found by the start of a word, and each one is listed once with words', () => {
  expect(findEmojis('THUMB', '').map(({ symbol }) => symbol)).toEqual(['👍', '👎']);
  expect(findEmojis(' ', 'unknown')).toEqual([]);
  const all = emojiGroups.flatMap(({ emojis }) => emojis);
  expect(new Set(all.map(({ symbol }) => symbol)).size).toBe(all.length);
  expect(all.filter(({ symbol, words }) => !words || /[a-z]/.test(symbol))).toEqual([]);
});
