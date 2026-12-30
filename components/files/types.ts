export interface Folder {
  id: string;
  name: string;
  parentFolderId: string | null;
  createdAt: string;
  owner: { id: string; displayName: string };
}

export interface StoredFile {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  preview: 'pdf' | 'image' | 'text' | 'docx' | 'xlsx' | null;
  createdAt: string;
  owner: { id: string; displayName: string };
  folder: { id: string; name: string } | null;
}

export type Item = { kind: 'folder'; folder: Folder } | { kind: 'file'; file: StoredFile };

export interface Listing { folders: Folder[]; files: StoredFile[]; breadcrumbs?: { id: string; name: string }[] }
export interface FolderNode { id: string; name: string; parentFolderId: string | null }
export interface Destination { id: string | null; name: string; depth: number }

export type Preview =
  | { kind: 'url'; url: string }
  | { kind: 'text'; text: string }
  | { kind: 'html'; html: string }
  | { kind: 'sheets'; sheets: { name: string; rows: string[][]; truncated: boolean }[] };
