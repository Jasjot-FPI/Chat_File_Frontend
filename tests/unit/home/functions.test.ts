import { expect, test } from 'vitest';
import { enabledModules } from '../../../components/home/functions';
import { member } from '../helpers/fixtures';

const paths = (...args: Parameters<typeof enabledModules>) => enabledModules(...args).map(({ href }) => href);

test('enabledModules lists only what the user can open', () => {
  expect(paths(member)).toEqual(['/chat', '/files']);
  expect(paths({ ...member, chatEnabled: false })).toEqual(['/files']);
  expect(paths({ ...member, chatEnabled: false, fileManagerEnabled: false })).toEqual([]);
  expect(paths(null)).toEqual([]);
});
