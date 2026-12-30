import { expect, test } from 'vitest';
import { itemLocation, itemName, itemPath, itemType, listDestinations, moveChange } from '../../../components/files/functions';
import type { Item } from '../../../components/files/types';
import { folder, storedFile } from '../helpers/fixtures';

test('conflict: a folder and a file with the same id and name have different paths', () => {
  const asFolder: Item = { kind: 'folder', folder: folder({ id: 'same', name: 'Plan' }) };
  const asFile: Item = { kind: 'file', file: storedFile({ id: 'same', name: 'Plan' }) };
  expect([itemName(asFolder), itemName(asFile)]).toEqual(['Plan', 'Plan']);
  expect([itemPath(asFolder), itemPath(asFile)]).toEqual(['/api/files/folders/same', '/api/files/same']);
});

const asItem = (overrides = {}): Item => ({ kind: 'folder', folder: folder(overrides) });
const fileItem = (overrides = {}): Item => ({ kind: 'file', file: storedFile(overrides) });

test('describes the type and location of an item', () => {
  expect([itemType(asItem()), itemType(fileItem()), itemType(fileItem({ name: 'README' }))]).toEqual(['Folder', 'TXT', 'File']);
  expect(itemLocation(fileItem(), undefined)).toBe('All files');
  expect(itemLocation(fileItem({ folder: { id: 'f1', name: 'Reports' } }), undefined)).toBe('Reports');
  expect(itemLocation(asItem(), undefined)).toBe('All files');
  expect(itemLocation(asItem({ parentFolderId: 'p' }), [{ id: 'p', name: 'Parent' }])).toBe('Parent');
  expect(itemLocation(asItem({ parentFolderId: 'p' }), undefined)).toBe('Subfolder');
});

test('a move names the parent as the API expects', () => {
  expect([moveChange(asItem(), 'x'), moveChange(fileItem(), null)]).toEqual([{ parentFolderId: 'x' }, { folderId: null }]);
});

test('conflict: a folder cannot be moved into itself or its subfolders', () => {
  const folders = [{ id: 'a', name: 'A', parentFolderId: null }, { id: 'b', name: 'B', parentFolderId: 'a' }, { id: 'c', name: 'C', parentFolderId: null }];
  expect(listDestinations(folders, 'a').map(({ id }) => id)).toEqual([null, 'c']);
  expect(listDestinations(folders, null).map(({ depth }) => depth)).toEqual([0, 1, 2, 1]);
});
