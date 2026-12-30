'use client';

import { useEffect, useRef, useState } from 'react';
import { SendHorizontal, Trash2 } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { Button, IconButton } from '../ui';
import { formatDuration, voiceMessageName } from './functions';

/** Formats browsers record in, with the file extension the API knows them by. */
const formats = [['audio/webm', 'weba'], ['audio/mp4', 'm4a'], ['audio/ogg', 'ogg']];

/** Records from the moment it is shown until it is sent or cancelled. */
export function VoiceRecorder({ onSend, onClose }: { onSend: (file: File) => void; onClose: () => void }) {
  const notify = useToast();
  const [seconds, setSeconds] = useState(0);
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const close = useRef(onClose);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stopStream = () => stream?.getTracks().forEach((track) => track.stop());
    const fail = (message: string) => {
      notify('error', message);
      close.current();
    };
    async function start() {
      // Browsers only give access to the microphone on HTTPS and localhost.
      if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') {
        fail('Voice messages only work on HTTPS or localhost.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stopStream();
          return;
        }
        const mimeType = formats.find(([type]) => MediaRecorder.isTypeSupported(type))?.[0];
        const next = new MediaRecorder(stream, { mimeType });
        next.start();
        setRecorder(next);
        timer = setInterval(() => setSeconds((value) => value + 1), 1000);
      } catch {
        if (active) fail('Allow the microphone in your browser to record a voice message.');
      }
    }
    void start();
    return () => { active = false; clearInterval(timer); stopStream(); };
  }, [notify]);

  function send() {
    if (recorder?.state !== 'recording') return;
    const type = recorder.mimeType.split(';')[0];
    const extension = formats.find(([format]) => format === type)?.[1] ?? 'weba';
    recorder.addEventListener('dataavailable', ({ data }) => {
      onSend(new File([data], `${voiceMessageName}.${extension}`, { type }));
      onClose();
    }, { once: true });
    recorder.stop();
  }

  return (
    <div aria-label="Voice message" className="flex items-center gap-3" role="group">
      <IconButton danger icon={Trash2} label="Cancel recording" onClick={onClose} />
      <p className="flex flex-1 items-center gap-2 text-sm" role="timer"><span className="size-2.5 animate-pulse rounded-full bg-rose-600" />{recorder ? `Recording ${formatDuration(seconds)}` : 'Starting…'}</p>
      <Button aria-label="Send voice message" className="h-10" disabled={!recorder} onClick={send}><SendHorizontal className="size-4" /></Button>
    </div>
  );
}
