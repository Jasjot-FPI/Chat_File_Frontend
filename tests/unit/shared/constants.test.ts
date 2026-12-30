import { expect, test } from 'vitest';
import { apiRoutes } from '../../../constants/api-routes';
import { pageRoutes } from '../../../constants/app';
import { pageMetadata } from '../../../constants/metadata';
import { appRoutes } from '../helpers/describe-route';

test('pageRoutes lists exactly the pages of the app directory, each with metadata', () => {
  expect(Object.values(pageRoutes).sort()).toEqual(appRoutes());
  expect(Object.keys(pageMetadata).sort()).toEqual(Object.keys(pageRoutes).sort());
});

test('conflict: values cannot change the address of an API route', () => {
  expect(apiRoutes.files.file('../a?b')).toBe('/api/files/..%2Fa%3Fb');
  expect(apiRoutes.files.search('a&b=c')).toBe('/api/files/search?q=a%26b%3Dc');
});

test('optional parameters are left out when empty', () => {
  expect([apiRoutes.files.items(null), apiRoutes.files.items('f1')]).toEqual(['/api/files/items', '/api/files/items?folderId=f1']);
  expect([apiRoutes.superAdmin.searchUsers(''), apiRoutes.superAdmin.searchUsers('a b')]).toEqual(['/api/super-admin/users', '/api/super-admin/users?search=a%20b']);
  expect([apiRoutes.chat.messages('c1'), apiRoutes.chat.messages('c1', 'm1')]).toEqual(['/api/chat/conversations/c1/messages', '/api/chat/conversations/c1/messages?before=m1']);
});
