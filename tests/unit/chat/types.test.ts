import { expect, test } from 'vitest';
import { mergeMessages } from '../../../components/chat/types';
import { message } from '../helpers/fixtures';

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
