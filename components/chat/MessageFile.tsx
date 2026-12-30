'use client';

import { useEffect, useState } from 'react';
import { Download, File as FileIcon, Play } from 'lucide-react';
import { apiRoutes } from '../../constants/api-routes';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { errorMessage } from '../../services/api-error';
import { formatBytes } from '../../utils/format';
import { saveBlob } from '../../utils/save-blob';
import { Button, Modal } from '../ui';
import type { Attachment, Message } from './types';

/** A file inside a message. Images are shown, audio and video play, and every other file is downloaded with a click. */
export function MessageFile({ message, file, mine }: { message: Message; file: Attachment; mine: boolean }) {
  const { requestBlob } = useAuth();
  const notify = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [enlarged, setEnlarged] = useState(false);
  const [busy, setBusy] = useState(false);
  const sent = !message.state;
  const path = apiRoutes.chat.attachment(message.conversationId, message.id);
  const kind = file.mimeType.split('/')[0];
  const showImage = sent && kind === 'image';
  const playable = sent && (kind === 'audio' || kind === 'video');

  useEffect(() => {
    if (!showImage) return;
    let active = true;
    requestBlob(path)
      .then((blob) => { if (active) setUrl(URL.createObjectURL(blob)); })
      .catch(() => undefined); // The file name stays visible and can still be clicked.
    return () => { active = false; };
  }, [path, requestBlob, showImage]);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  /** Audio and video are only loaded when someone wants to play them. */
  async function play() {
    setBusy(true);
    try {
      setUrl(URL.createObjectURL(await requestBlob(path)));
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not play the file.'));
    }
    setBusy(false);
  }

  async function download() {
    setBusy(true);
    try {
      saveBlob(await requestBlob(path), file.name);
    } catch (cause) {
      notify('error', errorMessage(cause, 'Could not download the file.'));
    }
    setBusy(false);
  }

  if (url && playable) {
    return kind === 'audio'
      ? <audio aria-label={file.name} autoPlay className="w-64 max-w-full" controls src={url} />
      : <video aria-label={file.name} autoPlay className="max-h-72 max-w-full rounded-xl" controls src={url} />;
  }
  if (url) {
    return (
      <>
        <button aria-label={`Open ${file.name}`} className="-mx-2 block overflow-hidden rounded-xl" onClick={() => setEnlarged(true)} type="button">
          {/* eslint-disable-next-line @next/next/no-img-element -- private blob URL, which next/image cannot optimize */}
          <img alt={file.name} className="max-h-72 min-h-16 min-w-16 max-w-full object-contain" src={url} />
        </button>
        {enlarged && (
          <Modal onClose={() => setEnlarged(false)} title={file.name} wide>
            <div className="flex justify-end border-b border-slate-200 px-5 py-2"><Button disabled={busy} onClick={download} variant="secondary"><Download className="size-4" />Download</Button></div>
            {/* eslint-disable-next-line @next/next/no-img-element -- private blob URL, which next/image cannot optimize */}
            <div className="grid place-items-center p-4"><img alt={file.name} className="max-h-[75dvh] max-w-full object-contain" src={url} /></div>
          </Modal>
        )}
      </>
    );
  }
  return (
    <button aria-label={`${playable ? 'Play' : 'Download'} ${file.name}`} className={`flex max-w-full items-center gap-3 rounded-lg p-2 text-left ${mine ? 'bg-indigo-500 enabled:hover:bg-indigo-400' : 'bg-slate-100 enabled:hover:bg-slate-200'}`} disabled={!sent || busy} onClick={playable ? play : download} type="button">
      {playable ? <Play className="size-6 shrink-0" /> : <FileIcon className="size-6 shrink-0" />}
      <span className="min-w-0">
        <span className="block truncate font-medium" title={file.name}>{file.name}</span>
        <span className={`block text-xs ${mine ? 'text-indigo-100' : 'text-slate-500'}`}>{formatBytes(file.sizeBytes)}{busy && ' · Loading…'}</span>
      </span>
      {sent && !playable && <Download className="size-4 shrink-0" />}
    </button>
  );
}
