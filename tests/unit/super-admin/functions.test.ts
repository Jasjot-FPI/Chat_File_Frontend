import { expect, test } from 'vitest';
import { accessMessage, replaceUser, userFilters } from '../../../components/super-admin/functions';
import type { ManagedUser } from '../../../components/super-admin/types';

const user = (overrides: Partial<ManagedUser> = {}): ManagedUser => ({
  id: 'a', displayName: 'Ann', email: 'ann@example.test', phone: null, isActive: true, chatEnabled: true, fileManagerEnabled: false, createdAt: '2026-01-05T10:00:00.000Z', ...overrides,
});

test('filters match on status and modules', () => {
  const matching = Object.entries(userFilters).filter(([, { matches }]) => matches(user())).map(([key]) => key);
  expect(matching).toEqual(['all', 'active', 'chat']);
});

test('replaceUser changes only the updated user', () => {
  const other = user({ id: 'b' });
  expect(replaceUser([user(), other], user({ displayName: 'Anna' }))).toEqual([user({ displayName: 'Anna' }), other]);
  expect(replaceUser(null, user())).toBeNull();
});

test('accessMessage describes the change', () => {
  expect([accessMessage('Chat', true, user()), accessMessage('Chat', false, user())]).toEqual(['Chat enabled for Ann.', 'Chat disabled for Ann.']);
});
