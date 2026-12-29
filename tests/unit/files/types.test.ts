import { expect, test } from 'vitest';
import { itemName, itemPath, type Item } from '../../../components/files/types';
import { folder, storedFile } from '../helpers/fixtures';

test('conflict: a folder and a file with the same id and name have different paths', () => {
  const asFolder: Item = { kind: 'folder', folder: folder({ id: 'same', name: 'Plan' }) };
  const asFile: Item = { kind: 'file', file: storedFile({ id: 'same', name: 'Plan' }) };
  expect([itemName(asFolder), itemName(asFile)]).toEqual(['Plan', 'Plan']);
  expect([itemPath(asFolder), itemPath(asFile)]).toEqual(['/api/files/folders/same', '/api/files/same']);
});
