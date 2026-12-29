import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { FilePreview } from '../../../components/files/FilePreview';
import type { StoredFile } from '../../../components/files/types';
import { auth, resetAuth } from '../helpers/auth-mock';
import { conflict, deferred, storedFile } from '../helpers/fixtures';

const { convertToHtml, readWorkbook } = vi.hoisted(() => ({ convertToHtml: vi.fn(), readWorkbook: vi.fn() }));
vi.mock('mammoth', () => ({ default: { convertToHtml } }));
vi.mock('read-excel-file/browser', () => ({ default: readWorkbook }));
vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));

/** jsdom blobs may lack the reading methods, so this provides what the component calls. */
const blob = (content = '') => ({ text: async () => content, arrayBuffer: async () => new ArrayBuffer(0) }) as Blob;
const handlers = { onClose: vi.fn(), onDownload: vi.fn() };
const element = (file: StoredFile) => <FilePreview file={file} {...handlers} />;
const createUrl = vi.spyOn(URL, 'createObjectURL');
const revokeUrl = vi.spyOn(URL, 'revokeObjectURL');

beforeEach(() => {
  resetAuth();
  auth.requestBlob.mockResolvedValue(blob());
  createUrl.mockReturnValue('blob:file');
});

describe('preview', () => {
  test('text', async () => {
    auth.requestBlob.mockResolvedValue(blob('line one'));
    render(element(storedFile()));
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await screen.findByText('line one')).toBeInTheDocument();
    expect(auth.requestBlob).toHaveBeenCalledWith('/api/files/d1/preview');
  });

  test('images and PDFs use a private URL that is released on close', async () => {
    const image = render(element(storedFile({ name: 'cat.png', preview: 'image' })));
    expect(await screen.findByRole('img', { name: 'cat.png' })).toHaveAttribute('src', 'blob:file');
    image.unmount();
    expect(revokeUrl).toHaveBeenCalledWith('blob:file');
    render(element(storedFile({ name: 'a.pdf', preview: 'pdf' })));
    expect(await screen.findByTitle('a.pdf')).toHaveAttribute('src', 'blob:file');
  });

  test('Word documents are shown in a frame without any permissions', async () => {
    convertToHtml.mockResolvedValue({ value: '<p>Doc</p><script>alert(1)</script>' });
    render(element(storedFile({ name: 'a.docx', preview: 'docx' })));
    const frame = await screen.findByTitle('a.docx');
    expect(frame).toHaveAttribute('sandbox', '');
    expect(frame.getAttribute('srcdoc')).toContain("default-src 'none'");
    expect(frame.getAttribute('srcdoc')).toContain('<p>Doc</p>');
  });

  test('spreadsheets have one tab per sheet', async () => {
    const date = new Date(2026, 0, 5);
    readWorkbook.mockResolvedValue([{ sheet: 'One', data: [['a', null, 5, date]] }, { sheet: 'Two', data: [['second']] }]);
    render(element(storedFile({ name: 'a.xlsx', preview: 'xlsx' })));
    await screen.findByRole('tab', { name: 'One', selected: true });
    expect(screen.getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['a', '', '5', date.toLocaleDateString()]);
    expect(screen.queryByText(/Showing the first/)).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Two' }));
    expect(screen.getByRole('cell')).toHaveTextContent('second');
  });

  test('large spreadsheets are cut off with a note', async () => {
    readWorkbook.mockResolvedValue([{ sheet: 'Wide', data: [Array.from({ length: 51 }, (_, index) => index)] }, { sheet: 'Long', data: Array.from({ length: 501 }, () => ['x']) }]);
    const { container } = render(element(storedFile({ preview: 'xlsx' })));
    expect(await screen.findByText(/Showing the first 500 rows and 50 columns/)).toBeInTheDocument();
    expect(container.querySelectorAll('td')).toHaveLength(50);
    await userEvent.click(screen.getByText('Long'));
    expect(container.querySelectorAll('tr')).toHaveLength(500);
  });
});

test.each([
  ['conflict: a file deleted meanwhile shows the message of the server', conflict('It was deleted.'), 'It was deleted.'],
  ['an unreadable file has a fallback message', new Error('x'), 'This file could not be displayed. You can still download it.'],
])('%s', async (_label, cause, text) => {
  auth.requestBlob.mockRejectedValue(cause);
  render(element(storedFile()));
  expect(await screen.findByText(text)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Download' }));
  expect(handlers.onDownload).toHaveBeenCalledTimes(1);
});

test('conflict: a slow file does not replace the one opened after it', async () => {
  const slow = deferred<Blob>();
  auth.requestBlob.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(blob('second'));
  const { rerender } = render(element(storedFile()));
  rerender(element(storedFile({ id: 'd2' })));
  await screen.findByText('second');
  await act(async () => { slow.resolve(blob('first')); });
  expect(screen.queryByText('first')).toBeNull();
  expect(screen.getByText('second')).toBeInTheDocument();
});

test('conflict: a file that loads after closing releases its URL', async () => {
  const slow = deferred<Blob>();
  auth.requestBlob.mockReturnValueOnce(slow.promise);
  const { unmount } = render(element(storedFile({ preview: 'image' })));
  unmount();
  slow.resolve(blob());
  await waitFor(() => expect(revokeUrl).toHaveBeenCalledWith('blob:file'));
});
