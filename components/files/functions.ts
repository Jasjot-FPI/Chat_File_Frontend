import { apiRoutes } from '../../constants/api-routes';
import { limits, pageRoutes, timing } from '../../constants/app';
import type { Destination, FolderNode, Item, Listing, Preview, StoredFile } from './types';

export const rootFolderName = 'All files';

export const itemName = (item: Item): string => (item.kind === 'folder' ? item.folder.name : item.file.name);
export const itemPath = (item: Item): string => (item.kind === 'folder' ? apiRoutes.files.folder(item.folder.id) : apiRoutes.files.file(item.file.id));
export const itemType = (item: Item): string => (item.kind === 'folder' ? 'Folder' : item.file.name.split('.').at(-1)!.toUpperCase());

export function itemLocation(item: Item, breadcrumbs: Listing['breadcrumbs']): string {
  if (item.kind === 'file') return item.file.folder?.name ?? rootFolderName;
  return item.folder.parentFolderId === null ? rootFolderName : breadcrumbs?.at(-1)?.name ?? 'Subfolder';
}

/** The API names the parent differently for folders and files. */
export const moveChange = (item: Item, destination: string | null) =>
  (item.kind === 'folder' ? { parentFolderId: destination } : { folderId: destination });

export const listItems = ({ folders, files }: Listing): Item[] => [
  ...folders.map((folder): Item => ({ kind: 'folder', folder })),
  ...files.map((file): Item => ({ kind: 'file', file })),
];

export const folderHref = (id: string | null) => (id ? { pathname: pageRoutes.files, query: { folder: id } } : pageRoutes.files);

/** Depth-first list of destinations. A folder being moved is skipped together with its subfolders. */
export function listDestinations(folders: FolderNode[], movingId: string | null): Destination[] {
  const children = Map.groupBy(folders, (folder) => folder.parentFolderId);
  const visit = (parentId: string | null, depth: number): Destination[] => (children.get(parentId) ?? [])
    .filter((folder) => folder.id !== movingId)
    .flatMap((folder) => [{ id: folder.id, name: folder.name, depth }, ...visit(folder.id, depth + 1)]);
  return [{ id: null, name: rootFolderName, depth: 0 }, ...visit(null, 1)];
}

/** Hands a downloaded file to the browser. */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), timing.downloadUrlLifetime);
}

export async function buildPreview(file: StoredFile, blob: Blob): Promise<Preview> {
  switch (file.preview) {
    case 'text':
      return { kind: 'text', text: await blob.text() };
    case 'docx': {
      const { default: mammoth } = await import('mammoth');
      const { value } = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
      // Untrusted document: shown in a fully sandboxed frame whose policy also blocks scripts and network access.
      return { kind: 'html', html: `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>body{font:16px/1.6 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1.5rem;color:#0f172a}img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #cbd5e1;padding:.4rem .6rem}</style>${value}` };
    }
    case 'xlsx': {
      const { default: readWorkbook } = await import('read-excel-file/browser');
      const sheets = await readWorkbook(blob);
      return {
        kind: 'sheets',
        sheets: sheets.map(({ sheet, data }) => ({
          name: sheet,
          truncated: data.length > limits.previewRows || data.some((row) => row.length > limits.previewColumns),
          rows: data.slice(0, limits.previewRows).map((row) => row.slice(0, limits.previewColumns).map((cell) => (
            cell === null ? '' : cell instanceof Date ? cell.toLocaleDateString() : String(cell)
          ))),
        })),
      };
    }
    default:
      return { kind: 'url', url: URL.createObjectURL(blob) };
  }
}
