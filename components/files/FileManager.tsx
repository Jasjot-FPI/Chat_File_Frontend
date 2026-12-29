'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronRight, Download, Eye, File as FileIcon, FileImage, FileSpreadsheet, FileText, Folder as FolderIcon,
  FolderInput, FolderOpen, FolderPlus, Pencil, Search, Trash2, Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { errorMessage } from '../../services/api';
import { formatBytes, formatDate } from '../../utils/format';
import { Button, ConfirmDialog, EmptyState, IconButton, inputClass, SkeletonRows } from '../ui';
import { FilePreview } from './FilePreview';
import { MoveDialog } from './MoveDialog';
import { NameDialog } from './NameDialog';
import { itemName, itemPath, type Folder, type Item, type StoredFile } from './types';

interface Listing { folders: Folder[]; files: StoredFile[]; breadcrumbs?: { id: string; name: string }[] }
type Dialog = { type: 'new-folder' } | { type: 'rename' | 'move' | 'delete'; item: Item } | { type: 'preview'; file: StoredFile };

const folderHref = (id: string | null) => (id ? { pathname: '/files', query: { folder: id } } : '/files');
const previewIcons = { pdf: FileText, image: FileImage, text: FileText, docx: FileText, xlsx: FileSpreadsheet };

export function FileManager() {
  const { request, requestBlob } = useAuth();
  const notify = useToast();
  const folderId = useSearchParams().get('folder');
  const [search, setSearch] = useState('');
  const [listing, setListing] = useState<{ key: string; data: Listing } | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const query = search.trim();
  const path = query
    ? `/api/files/search?q=${encodeURIComponent(query)}`
    : `/api/files/items${folderId ? `?folderId=${encodeURIComponent(folderId)}` : ''}`;
  const reload = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      request<Listing>(path)
        .then((data) => { if (active) { setListing({ key: path, data }); setError(null); } })
        .catch((cause) => { if (active) setError({ key: path, message: errorMessage(cause, 'Could not load files.') }); });
    }, query ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [path, query, request, version]);

  // Keep showing earlier search results while typing, but never another folder's content.
  const data = listing && (listing.key === path || (query && listing.key.includes('/search'))) ? listing.data : null;
  const items: Item[] = data ? [
    ...data.folders.map((folder): Item => ({ kind: 'folder', folder })),
    ...data.files.map((file): Item => ({ kind: 'file', file })),
  ] : [];

  async function uploadFiles(files: File[]) {
    if (files.length === 0 || upload) return;
    let uploaded = 0;
    for (const [index, file] of files.entries()) {
      setUpload({ done: index, total: files.length });
      const body = new FormData();
      body.append('file', file);
      try {
        await request(`/api/files/upload${folderId ? `?folderId=${encodeURIComponent(folderId)}` : ''}`, { method: 'POST', body });
        uploaded += 1;
      } catch (cause) {
        notify('error', `${file.name}: ${errorMessage(cause, 'Upload failed.')}`);
      }
    }
    setUpload(null);
    if (uploaded > 0) {
      notify('success', uploaded === 1 ? 'File uploaded.' : `${uploaded} files uploaded.`);
      reload();
    }
  }

  async function save(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await work();
      notify('success', message);
      setDialog(null);
      reload();
    } catch (cause) {
      notify('error', errorMessage(cause, 'The change could not be saved.'));
    } finally {
      setBusy(false);
    }
  }

  const patch = (item: Item, change: object) => request(itemPath(item), { method: 'PATCH', body: JSON.stringify(change) });

  async function download(file: StoredFile) {
    try {
      const url = URL.createObjectURL(await requestBlob(`/api/files/${file.id}/download`));
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not download the file.'));
    }
  }

  return (
    <div
      className={`rounded-2xl ${dragging ? 'ring-4 ring-indigo-300' : ''}`}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); void uploadFiles([...event.dataTransfer.files]); }}
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">File Manager</h1>
          <p className="mt-1 text-sm text-slate-500">Shared with everyone who has File Manager access.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setDialog({ type: 'new-folder' })} variant="secondary"><FolderPlus className="size-4" />New folder</Button>
          <Button disabled={upload !== null} onClick={() => input.current?.click()}><Upload className="size-4" />{upload ? `Uploading ${upload.done + 1} of ${upload.total}…` : 'Upload'}</Button>
          <input aria-label="Choose files to upload" className="hidden" multiple onChange={(event) => { void uploadFiles([...event.target.files ?? []]); event.target.value = ''; }} ref={input} type="file" />
        </div>
      </header>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center">
          <nav aria-label="Folder path" className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-sm">
            {query ? <span className="font-medium">Results for “{query}”</span> : (
              <>
                <Link className="rounded px-1.5 py-1 font-medium hover:bg-slate-100" href={folderHref(null)}>All files</Link>
                {data?.breadcrumbs?.map((crumb) => (
                  <span className="flex min-w-0 items-center gap-1" key={crumb.id}>
                    <ChevronRight className="size-4 shrink-0 text-slate-400" />
                    <Link aria-current={crumb.id === folderId ? 'page' : undefined} className="max-w-48 truncate rounded px-1.5 py-1 font-medium hover:bg-slate-100" href={folderHref(crumb.id)}>{crumb.name}</Link>
                  </span>
                ))}
              </>
            )}
          </nav>
          <label className="relative sm:w-72">
            <Search className="absolute top-2.5 left-3 size-4 text-slate-400" />
            <input aria-label="Search files and folders" className={`${inputClass} pl-9`} maxLength={100} onChange={(event) => setSearch(event.target.value)} placeholder="Search files and folders" type="search" value={search} />
          </label>
        </div>

        {error?.key === path ? (
          <div className="p-8 text-center text-sm text-rose-700" role="alert"><p>{error.message}</p><Button className="mt-4" onClick={reload} variant="secondary">Try again</Button></div>
        ) : !data ? <SkeletonRows /> : items.length === 0 ? (
          <EmptyState icon={query ? Search : FolderOpen} title={query ? 'Nothing found' : 'This folder is empty'}>
            {query ? 'Try a different name.' : 'Drop files here, or use Upload to add some.'}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500">
                <tr>{['Name', 'Type', 'Size', 'Uploaded', 'Owner', 'Location', 'Actions'].map((heading) => <th className="px-4 py-3 font-medium" key={heading} scope="col">{heading}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const name = itemName(item);
                  const entry = item.kind === 'folder' ? item.folder : item.file;
                  const Icon = item.kind === 'folder' ? FolderIcon : item.file.preview ? previewIcons[item.file.preview] : FileIcon;
                  const location = item.kind === 'file' ? item.file.folder?.name ?? 'All files'
                    : item.folder.parentFolderId === null ? 'All files'
                      : data.breadcrumbs?.at(-1)?.name ?? 'Subfolder';
                  const label = <><Icon className={`size-5 shrink-0 ${item.kind === 'folder' ? 'fill-amber-100 text-amber-500' : 'text-slate-400'}`} /><span className="truncate">{name}</span></>;
                  const nameClass = 'flex w-full min-w-0 items-center gap-3 text-left font-medium hover:text-indigo-700';
                  return (
                    <tr className="hover:bg-slate-50" key={entry.id}>
                      <td className="max-w-72 px-4 py-3">
                        {item.kind === 'folder'
                          ? <Link className={nameClass} href={folderHref(item.folder.id)} onClick={() => setSearch('')} title={name}>{label}</Link>
                          : <button className={nameClass} onClick={() => (item.file.preview ? setDialog({ type: 'preview', file: item.file }) : download(item.file))} title={name} type="button">{label}</button>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">{item.kind === 'folder' ? 'Folder' : name.split('.').at(-1)?.toUpperCase()}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 tabular-nums">{item.kind === 'folder' ? '–' : formatBytes(item.file.sizeBytes)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDate(entry.createdAt)}</td>
                      <td className="max-w-36 truncate px-4 py-3 text-slate-600">{entry.owner.displayName}</td>
                      <td className="max-w-36 truncate px-4 py-3 text-slate-600">{location}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {item.kind === 'file' && item.file.preview && <IconButton icon={Eye} label={`Preview ${name}`} onClick={() => setDialog({ type: 'preview', file: item.file })} />}
                        {item.kind === 'file' && <IconButton icon={Download} label={`Download ${name}`} onClick={() => download(item.file)} />}
                        <IconButton icon={Pencil} label={`Rename ${name}`} onClick={() => setDialog({ type: 'rename', item })} />
                        <IconButton icon={FolderInput} label={`Move ${name}`} onClick={() => setDialog({ type: 'move', item })} />
                        <IconButton danger icon={Trash2} label={`Delete ${name}`} onClick={() => setDialog({ type: 'delete', item })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {dialog?.type === 'new-folder' && <NameDialog action="Create" busy={busy} initial="" onClose={() => setDialog(null)} onSubmit={(name) => save(() => request('/api/files/folders', { method: 'POST', body: JSON.stringify({ name, parentFolderId: folderId }) }), 'Folder created.')} title="New folder" />}
      {dialog?.type === 'rename' && <NameDialog action="Rename" busy={busy} initial={itemName(dialog.item)} onClose={() => setDialog(null)} onSubmit={(name) => save(() => patch(dialog.item, { name }), 'Renamed.')} title={`Rename ${dialog.item.kind}`} />}
      {dialog?.type === 'move' && <MoveDialog busy={busy} item={dialog.item} onClose={() => setDialog(null)} onMove={(destination) => save(() => patch(dialog.item, dialog.item.kind === 'folder' ? { parentFolderId: destination } : { folderId: destination }), 'Moved.')} />}
      {dialog?.type === 'delete' && (
        <ConfirmDialog
          action="Delete"
          busy={busy}
          message={dialog.item.kind === 'folder'
            ? `“${itemName(dialog.item)}” and everything inside it will be permanently deleted for everyone.`
            : `“${itemName(dialog.item)}” will be permanently deleted for everyone.`}
          onClose={() => setDialog(null)}
          onConfirm={() => save(() => request(itemPath(dialog.item), { method: 'DELETE' }), 'Deleted.')}
          title={`Delete this ${dialog.item.kind}?`}
        />
      )}
      {dialog?.type === 'preview' && <FilePreview file={dialog.file} onClose={() => setDialog(null)} onDownload={() => download(dialog.file)} />}
    </div>
  );
}
