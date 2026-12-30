import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { FileManager } from '../../../components/files/FileManager';
import { answer, auth, bodyOf, callsTo, resetAuth } from '../helpers/auth-mock';
import { conflict, deferred, folder, storedFile } from '../helpers/fixtures';
import { location } from '../helpers/navigation-mock';
import { notify } from '../helpers/toast-mock';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

const root = '/api/files/items';
let routes: Parameters<typeof answer>[0];

beforeEach(() => {
  resetAuth();
  location.search = '';
  routes = { [`GET ${root}`]: () => ({ folders: [folder()], files: [storedFile()], breadcrumbs: [] }) };
  answer(routes);
});

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const search = (value: string) => fireEvent.change(screen.getByLabelText('Search files and folders'), { target: { value } });
const dialog = () => within(screen.getByRole('dialog'));
const nameAs = (value: string) => fireEvent.change(dialog().getByLabelText('Name'), { target: { value } });
const submit = (name: string) => fireEvent.click(dialog().getByRole('button', { name }));
const upload = (...files: File[]) => fireEvent.change(screen.getByLabelText('Choose files to upload'), { target: { files } });
const toast = (tone: string, text: string) => waitFor(() => expect(notify).toHaveBeenCalledWith(tone, text));
async function show() {
  const view = render(<FileManager />);
  await screen.findByRole('table');
  return view;
}

describe('listing', () => {
  test('shows folders and files with their details', async () => {
    await show();
    const [, folderRow, fileRow] = screen.getAllByRole('row').map((row) => within(row).queryAllByRole('cell').map((cell) => cell.textContent));
    expect(folderRow.slice(0, 3)).toEqual(['Reports', 'Folder', '–']);
    expect(fileRow.slice(0, 3)).toEqual(['plan.txt', 'TXT', '2.0 KB']);
    expect(fileRow.slice(4, 6)).toEqual(['Olive Owner', 'All files']);
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/files?folder=f1');
  });

  test('shows the path and locations inside a folder', async () => {
    location.search = 'folder=f1';
    routes[`GET ${root}?folderId=f1`] = () => ({
      folders: [folder({ id: 'f2', name: 'Inner', parentFolderId: 'f1' })],
      files: [storedFile({ folder: { id: 'f1', name: 'Reports' }, preview: null })],
      breadcrumbs: [{ id: 'f1', name: 'Reports' }],
    });
    await show();
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('cell', { name: 'Reports' })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Preview/ })).toBeNull();
  });

  test('explains an empty folder', async () => {
    routes[`GET ${root}`] = () => ({ folders: [], files: [] });
    render(<FileManager />);
    expect(await screen.findByText('This folder is empty')).toBeInTheDocument();
  });

  test('can be retried after an error', async () => {
    routes[`GET ${root}`] = () => { throw new Error('x'); };
    render(<FileManager />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load files.');
    routes[`GET ${root}`] = () => ({ folders: [], files: [storedFile()] });
    click('Try again');
    await screen.findByRole('table');
  });

  test('conflict: a slow folder never appears in the folder opened after it', async () => {
    const slow = deferred<object>();
    routes[`GET ${root}`] = () => slow.promise;
    routes[`GET ${root}?folderId=f1`] = () => ({ folders: [], files: [storedFile({ name: 'inside.txt' })] });
    const { rerender } = render(<FileManager />);
    await waitFor(() => expect(auth.request).toHaveBeenCalledTimes(1));
    location.search = 'folder=f1';
    rerender(<FileManager />);
    await screen.findByText('inside.txt');
    await act(async () => { slow.resolve({ folders: [], files: [storedFile({ name: 'root.txt' })] }); });
    expect(screen.queryByText('root.txt')).toBeNull();
    expect(screen.getByText('inside.txt')).toBeInTheDocument();
  });
});

describe('search', () => {
  test('waits for a pause, encodes the text and shows results', async () => {
    routes['GET /api/files/search?q=a%26b'] = () => ({ folders: [folder({ parentFolderId: 'x' })], files: [] });
    await show();
    search('a');
    search(' a&b ');
    expect(await screen.findByRole('cell', { name: 'Subfolder' })).toBeInTheDocument();
    expect(screen.getByText('Results for “a&b”')).toBeInTheDocument();
    expect(auth.request).toHaveBeenCalledTimes(2);
  });

  test('explains when nothing is found', async () => {
    routes['GET /api/files/search?q=zzz'] = () => ({ folders: [], files: [] });
    await show();
    search('zzz');
    expect(await screen.findByText('Nothing found')).toBeInTheDocument();
  });

  test('conflict: a slow older search does not replace newer results', async () => {
    const slow = deferred<object>();
    routes['GET /api/files/search?q=a'] = () => slow.promise;
    routes['GET /api/files/search?q=ab'] = () => ({ folders: [], files: [storedFile({ name: 'newer.txt' })] });
    await show();
    search('a');
    await waitFor(() => expect(callsTo('GET', '/api/files/search?q=a')).toHaveLength(1));
    search('ab');
    await screen.findByText('newer.txt');
    await act(async () => { slow.resolve({ folders: [], files: [storedFile({ name: 'older.txt' })] }); });
    expect(screen.queryByText('older.txt')).toBeNull();
    expect(screen.getByText('newer.txt')).toBeInTheDocument();
  });
});

describe('changes', () => {
  test('a new folder is created in the open folder', async () => {
    location.search = 'folder=f1';
    routes[`GET ${root}?folderId=f1`] = routes[`GET ${root}`];
    routes['POST /api/files/folders'] = () => ({});
    await show();
    click('New folder');
    nameAs('Budget');
    submit('Create');
    await toast('success', 'Folder created.');
    expect(bodyOf('POST', '/api/files/folders')).toEqual({ name: 'Budget', parentFolderId: 'f1' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(callsTo('GET', `${root}?folderId=f1`)).toHaveLength(2));
  });

  test.each([
    ['folder', 'Reports', '/api/files/folders/f1', { parentFolderId: 'b' }],
    ['file', 'plan.txt', '/api/files/d1', { folderId: 'b' }],
  ])('a %s can be renamed, moved and deleted', async (kind, name, path, moved) => {
    routes[`PATCH ${path}`] = () => ({});
    routes[`DELETE ${path}`] = () => undefined;
    routes['GET /api/files/folders'] = () => ({ folders: [{ id: 'b', name: 'Beta', parentFolderId: null }] });
    await show();

    click(`Rename ${name}`);
    nameAs('Renamed');
    submit('Rename');
    await toast('success', 'Renamed.');
    expect(bodyOf('PATCH', path)).toEqual({ name: 'Renamed' });

    click(`Move ${name}`);
    fireEvent.click(await screen.findByRole('radio', { name: 'Beta' }));
    submit('Move here');
    await toast('success', 'Moved.');
    expect(bodyOf('PATCH', path)).toEqual(moved);

    click(`Delete ${name}`);
    expect(screen.getByRole('dialog', { name: `Delete this ${kind}?` })).toBeInTheDocument();
    submit('Delete');
    await toast('success', 'Deleted.');
    expect(callsTo('DELETE', path)).toHaveLength(1);
  });

  test('conflict: a name already in use keeps the dialog and the typed name', async () => {
    routes['PATCH /api/files/d1'] = () => { throw conflict(); };
    await show();
    click('Rename plan.txt');
    nameAs('taken.txt');
    submit('Rename');
    await toast('error', 'A record with those details already exists.');
    expect(dialog().getByLabelText('Name')).toHaveValue('taken.txt');
    expect(dialog().getByRole('button', { name: 'Rename' })).toBeEnabled();
    expect(callsTo('GET', root)).toHaveLength(1);
  });

  test('conflict: a move that became invalid is explained and can be corrected', async () => {
    const text = 'A folder cannot be moved into itself or one of its subfolders.';
    routes['GET /api/files/folders'] = () => ({ folders: [{ id: 'b', name: 'Beta', parentFolderId: null }] });
    routes['PATCH /api/files/folders/f1'] = () => { throw conflict(text, 'INVALID_MOVE'); };
    await show();
    click('Move Reports');
    fireEvent.click(await screen.findByRole('radio', { name: 'Beta' }));
    submit('Move here');
    await toast('error', text);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('conflict: a change cannot be sent twice', async () => {
    const pending = deferred<void>();
    routes['DELETE /api/files/d1'] = () => pending.promise;
    await show();
    click('Delete plan.txt');
    submit('Delete');
    submit('Working…');
    await act(async () => { pending.resolve(); });
    expect(callsTo('DELETE', '/api/files/d1')).toHaveLength(1);
  });

  test.each([['New folder', 'new folder'], ['Rename plan.txt', 'rename'], ['Delete plan.txt', 'delete']])('%s can be cancelled', async (name) => {
    await show();
    click(name);
    submit('Cancel');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('upload', () => {
  const path = '/api/files/upload';
  const [first, second] = ['a.txt', 'b.txt'].map((name) => new File(['x'], name));

  test('sends each file and reloads', async () => {
    routes[`POST ${path}`] = () => ({});
    await show();
    upload(first, second);
    await toast('success', '2 files uploaded.');
    expect(callsTo('POST', path).map(([, init]) => (init.data.get('file') as File).name)).toEqual(['a.txt', 'b.txt']);
    await waitFor(() => expect(callsTo('GET', root)).toHaveLength(2));
  });

  test('a file that is too large is named and not sent', async () => {
    await show();
    const film = new File(['x'], 'film.mp4');
    Object.defineProperty(film, 'size', { value: 25 * 1024 * 1024 + 1 });
    upload(film);
    await toast('error', 'film.mp4: files can be at most 25 MB.');
    expect(callsTo('POST', path)).toHaveLength(0);
  });

  test('conflict: a rejected file is named and the others are still uploaded', async () => {
    routes[`POST ${path}`] = (init) => {
      if (((init!.data as FormData).get('file') as File).name === 'a.txt') throw conflict('Already exists.');
      return {};
    };
    await show();
    upload(first, second);
    await toast('error', 'a.txt: Already exists.');
    await toast('success', 'File uploaded.');
  });

  test('conflict: a second upload waits until the first is done', async () => {
    const pending = deferred<object>();
    routes[`POST ${path}`] = () => pending.promise;
    const { container } = await show();
    upload(first);
    expect(await screen.findByRole('button', { name: 'Uploading 1 of 1…' })).toBeDisabled();
    fireEvent.drop(container.firstElementChild!, { dataTransfer: { files: [second], types: ['Files'] } });
    await act(async () => { pending.resolve({}); });
    await toast('success', 'File uploaded.');
    expect(callsTo('POST', path)).toHaveLength(1);
  });

  test('accepts dropped files into the open folder', async () => {
    location.search = 'folder=f1';
    routes[`GET ${root}?folderId=f1`] = routes[`GET ${root}`];
    routes[`POST ${path}?folderId=f1`] = () => ({});
    const { container } = await show();
    const area = container.firstElementChild!;
    fireEvent.dragOver(area, { dataTransfer: { types: ['Files'] } });
    expect(area).toHaveClass('ring-4');
    fireEvent.dragLeave(area);
    expect(area).not.toHaveClass('ring-4');
    fireEvent.drop(area, { dataTransfer: { files: [first], types: ['Files'] } });
    await toast('success', 'File uploaded.');
  });

  test('nothing happens without files', async () => {
    await show();
    upload();
    expect(callsTo('POST', path)).toHaveLength(0);
  });
});

describe('opening files', () => {
  test('preview opens in a dialog', async () => {
    auth.requestBlob.mockResolvedValue({ text: async () => 'content' });
    await show();
    click('Preview plan.txt');
    expect(await screen.findByText('content')).toBeInTheDocument();
    submit('Close');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a file without preview is downloaded under its name', async () => {
    routes[`GET ${root}`] = () => ({ folders: [], files: [storedFile({ name: 'data.zip', preview: null })] });
    auth.requestBlob.mockResolvedValue(new Blob(['x']));
    let downloaded = '';
    const anchor = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click(this: HTMLAnchorElement) { downloaded = this.download; });
    await show();
    click('data.zip');
    await waitFor(() => expect(downloaded).toBe('data.zip'));
    expect(auth.requestBlob).toHaveBeenCalledWith('/api/files/d1/download');
    anchor.mockRestore();
  });

  test('conflict: a file deleted by someone else is reported', async () => {
    auth.requestBlob.mockRejectedValue(conflict('The file was not found.', 'FILE_NOT_FOUND'));
    await show();
    click('Download plan.txt');
    await toast('error', 'The file was not found.');
  });
});
