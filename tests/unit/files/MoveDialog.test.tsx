import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { MoveDialog } from '../../../components/files/MoveDialog';
import type { Item } from '../../../components/files/types';
import { answer, auth, resetAuth } from '../helpers/auth-mock';
import { conflict, folder, storedFile } from '../helpers/fixtures';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));

const tree = [
  { id: 'a', name: 'Alpha', parentFolderId: null },
  { id: 'a1', name: 'Alpha child', parentFolderId: 'a' },
  { id: 'a2', name: 'Alpha grandchild', parentFolderId: 'a1' },
  { id: 'b', name: 'Beta', parentFolderId: null },
];
const handlers = { onMove: vi.fn(), onClose: vi.fn() };
const show = (item: Item, busy = false) => render(<MoveDialog busy={busy} item={item} {...handlers} />);
const names = async () => (await screen.findAllByRole('radio')).map((radio) => radio.closest('label')!.textContent);
const move = () => screen.getByRole('button', { name: 'Move here' });

beforeEach(() => { resetAuth(); answer({ 'GET /api/files/folders': () => ({ folders: tree }) }); });

test('lists every folder below its parent and moves a file', async () => {
  show({ kind: 'file', file: storedFile() });
  expect(await names()).toEqual(['All files', 'Alpha', 'Alpha child', 'Alpha grandchild', 'Beta']);
  await userEvent.click(screen.getByRole('radio', { name: 'Alpha child' }));
  await userEvent.click(move());
  expect(handlers.onMove).toHaveBeenCalledWith('a1');
});

test('conflict: a folder cannot be moved into itself or its subfolders', async () => {
  show({ kind: 'folder', folder: folder({ id: 'a', name: 'Alpha' }) });
  expect(await names()).toEqual(['All files', 'Beta']);
});

test('conflict: the current location is selected and is not a valid move', async () => {
  show({ kind: 'file', file: storedFile({ folder: { id: 'b', name: 'Beta' } }) });
  expect(await screen.findByRole('radio', { name: 'Beta' })).toBeChecked();
  expect(move()).toBeDisabled();
  await userEvent.click(screen.getByRole('radio', { name: 'All files' }));
  await userEvent.click(move());
  expect(handlers.onMove).toHaveBeenCalledWith(null);
});

test('conflict: cannot be moved twice while saving', async () => {
  show({ kind: 'file', file: storedFile() }, true);
  await userEvent.click(await screen.findByRole('radio', { name: 'Beta' }));
  expect(move()).toBeDisabled();
});

test('shows why folders could not be loaded', async () => {
  auth.request.mockRejectedValue(conflict('Busy.'));
  show({ kind: 'file', file: storedFile() });
  expect(await screen.findByRole('alert')).toHaveTextContent('Busy.');
  expect(move()).toBeDisabled();
});
