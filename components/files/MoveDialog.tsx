'use client';

import { useEffect, useState } from 'react';
import { Folder as FolderIcon } from 'lucide-react';
import { apiRoutes } from '../../constants/api-routes';
import { useAuth } from '../../contexts/AuthContext';
import { errorMessage } from '../../services/api-error';
import { Button, Modal, SkeletonRows } from '../ui';
import { itemName, listDestinations } from './functions';
import type { FolderNode, Item } from './types';

export function MoveDialog({ item, busy, onMove, onClose }: {
  item: Item; busy: boolean; onMove: (folderId: string | null) => void; onClose: () => void;
}) {
  const { request } = useAuth();
  const current = item.kind === 'folder' ? item.folder.parentFolderId : item.file.folder?.id ?? null;
  const [folders, setFolders] = useState<FolderNode[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(current);

  useEffect(() => {
    let active = true;
    request<{ folders: FolderNode[] }>(apiRoutes.files.folders)
      .then((result) => { if (active) setFolders(result.folders); })
      .catch((cause) => { if (active) setError(errorMessage(cause, 'Could not load folders.')); });
    return () => { active = false; };
  }, [request]);

  return (
    <Modal onClose={onClose} title={`Move “${itemName(item)}”`}>
      {error ? <p className="text-sm text-rose-700" role="alert">{error}</p> : !folders ? <SkeletonRows rows={3} /> : (
        <fieldset className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
          <legend className="sr-only">Destination folder</legend>
          {listDestinations(folders, item.kind === 'folder' ? item.folder.id : null).map(({ id, name, depth }) => (
            <label className="flex cursor-pointer items-center gap-2 py-2 pr-3 text-sm has-checked:bg-indigo-50 has-checked:text-indigo-700" key={id ?? 'root'} style={{ paddingLeft: `${0.75 + depth * 1.25}rem` }}>
              <input checked={selected === id} className="accent-indigo-600" name="destination" onChange={() => setSelected(id)} type="radio" />
              <FolderIcon className="size-4 shrink-0 text-amber-500" /><span className="truncate">{name}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose} variant="secondary">Cancel</Button>
        <Button disabled={busy || !folders || selected === current} onClick={() => onMove(selected)}>Move here</Button>
      </div>
    </Modal>
  );
}
