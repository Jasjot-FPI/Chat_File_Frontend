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

export const itemName = (item: Item): string => (item.kind === 'folder' ? item.folder.name : item.file.name);
export const itemPath = (item: Item): string => (item.kind === 'folder' ? `/api/files/folders/${item.folder.id}` : `/api/files/${item.file.id}`);
