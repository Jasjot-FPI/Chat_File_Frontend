'use client';

import { useEffect, useState } from 'react';
import { Download, FileWarning } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { errorMessage } from '../../services/api';
import { Button, EmptyState, Modal, SkeletonRows } from '../ui';
import type { StoredFile } from './types';

const maxRows = 500;
const maxColumns = 50;

type Preview =
  | { kind: 'url'; url: string }
  | { kind: 'text'; text: string }
  | { kind: 'html'; html: string }
  | { kind: 'sheets'; sheets: { name: string; rows: string[][]; truncated: boolean }[] };

async function buildPreview(file: StoredFile, blob: Blob): Promise<Preview> {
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
          truncated: data.length > maxRows || data.some((row) => row.length > maxColumns),
          rows: data.slice(0, maxRows).map((row) => row.slice(0, maxColumns).map((cell) => (
            cell === null ? '' : cell instanceof Date ? cell.toLocaleDateString() : String(cell)
          ))),
        })),
      };
    }
    default:
      return { kind: 'url', url: URL.createObjectURL(blob) };
  }
}

export function FilePreview({ file, onClose, onDownload }: { file: StoredFile; onClose: () => void; onDownload: () => void }) {
  const { requestBlob } = useAuth();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let url = '';
    requestBlob(`/api/files/${file.id}/preview`)
      .then((blob) => buildPreview(file, blob))
      .then((result) => {
        if (result.kind === 'url') url = result.url;
        if (active) setPreview(result);
        else if (url) URL.revokeObjectURL(url);
      })
      .catch((cause) => { if (active) setError(errorMessage(cause, 'This file could not be displayed. You can still download it.')); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [file, requestBlob]);

  return (
    <Modal onClose={onClose} title={file.name} wide>
      <div className="flex h-full flex-col">
        <div className="flex justify-end border-b border-slate-200 px-5 py-2"><Button onClick={onDownload} variant="secondary"><Download className="size-4" />Download</Button></div>
        <div className="min-h-0 flex-1 overflow-auto bg-slate-100">
          {error ? <EmptyState icon={FileWarning} title="Preview unavailable">{error}</EmptyState>
            : !preview ? <SkeletonRows /> : <PreviewBody file={file} preview={preview} />}
        </div>
      </div>
    </Modal>
  );
}

function PreviewBody({ file, preview }: { file: StoredFile; preview: Preview }) {
  const [sheetIndex, setSheetIndex] = useState(0);
  if (preview.kind === 'text') return <pre className="min-h-full bg-white p-5 font-mono text-sm break-words whitespace-pre-wrap">{preview.text}</pre>;
  if (preview.kind === 'html') return <iframe className="block size-full bg-white" sandbox="" srcDoc={preview.html} title={file.name} />;
  if (preview.kind === 'url') {
    return file.preview === 'pdf'
      ? <iframe className="block size-full" src={preview.url} title={file.name} />
      // eslint-disable-next-line @next/next/no-img-element -- private blob URL, which next/image cannot optimize
      : <div className="grid min-h-full place-items-center p-4"><img alt={file.name} className="max-h-[75dvh] max-w-full object-contain" src={preview.url} /></div>;
  }
  const sheet = preview.sheets[sheetIndex];
  return (
    <div className="flex h-full flex-col bg-white">
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="border-collapse text-sm">
          <tbody>{sheet?.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td className="max-w-80 truncate border border-slate-200 px-3 py-1.5" key={cellIndex}>{cell}</td>)}</tr>)}</tbody>
        </table>
        {sheet?.truncated && <p className="p-4 text-sm text-slate-500">Showing the first {maxRows} rows and {maxColumns} columns. Download the file to see everything.</p>}
      </div>
      <div className="flex gap-1 overflow-x-auto border-t border-slate-200 p-2" role="tablist">
        {preview.sheets.map(({ name }, index) => <button aria-selected={index === sheetIndex} className={`rounded-md px-3 py-1.5 text-sm whitespace-nowrap ${index === sheetIndex ? 'bg-indigo-50 font-medium text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`} key={name} onClick={() => setSheetIndex(index)} role="tab" type="button">{name}</button>)}
      </div>
    </div>
  );
}
