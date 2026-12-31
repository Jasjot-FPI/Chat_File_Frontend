'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Mic, Plus, SendHorizontal, Smile, X } from 'lucide-react';
import { limits, timing } from '../../constants/app';
import { useToast } from '../../contexts/ToastContext';
import { formatBytes } from '../../utils/format';
import { Button, IconButton, inputClass } from '../ui';
import { EmojiPicker } from './EmojiPicker';
import { insertText, quoteOf } from './functions';
import { QuoteText } from './MessageBubble';
import type { Message } from './types';
import { VoiceRecorder } from './VoiceRecorder';

/** What the next message is: an answer to a message, or a new text for it. */
export interface ComposerMode { type: 'reply' | 'edit'; message: Message }

/** The box at the bottom of a chat: files, emojis and text. Chosen files are only sent with the Send button. */
export function MessageComposer({ ready, userId, mode, onCancelMode, onSend, onSendFiles, onTyping }: {
  /** False while the messages load. */
  ready: boolean;
  userId: string;
  /** Use a new key when editing starts or ends, so the box starts with the right text. */
  mode: ComposerMode | null;
  onCancelMode: () => void;
  onSend: (body: string) => void;
  /** `isReply` is false when the text sent with the files is already the reply. */
  onSendFiles: (files: File[], isReply: boolean) => void;
  onTyping: (isTyping: boolean) => void;
}) {
  const notify = useToast();
  const [draft, setDraft] = useState(mode?.type === 'edit' ? mode.message.body : '');
  const [recording, setRecording] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [picking, setPicking] = useState(false);
  const lastTypingAt = useRef(0);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const closePicker = useCallback(() => setPicking(false), []);

  useEffect(() => () => clearTimeout(idleTimer.current), []);
  useEffect(() => { if (mode) textBox.current?.focus(); }, [mode]);

  function stopTyping() {
    clearTimeout(idleTimer.current);
    if (lastTypingAt.current) onTyping(false);
    lastTypingAt.current = 0;
  }

  function changeDraft(value: string) {
    setDraft(value);
    if (!value.trim()) {
      stopTyping();
      return;
    }
    if (Date.now() - lastTypingAt.current > timing.typingInterval) {
      lastTypingAt.current = Date.now();
      onTyping(true);
    }
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(stopTyping, timing.typingInterval);
  }

  /** Puts the emoji where the cursor is, and the cursor after the emoji. */
  function addEmoji(emoji: string) {
    const box = textBox.current;
    if (!box) return;
    const next = insertText(draft, emoji, box.selectionStart, box.selectionEnd);
    if (next.text.length > limits.messageLength) return;
    changeDraft(next.text);
    requestAnimationFrame(() => box.setSelectionRange(next.cursor, next.cursor));
  }

  function addFiles(chosen: File[]) {
    const fitting = chosen.filter((file) => file.size <= limits.uploadMegabytes * 1024 * 1024);
    for (const file of chosen) {
      if (!fitting.includes(file)) notify('error', `${file.name}: files can be at most ${limits.uploadMegabytes} MB.`);
    }
    setFiles((current) => [...current, ...fitting]);
    textBox.current?.focus();
  }

  const body = draft.trim();
  const editing = mode?.type === 'edit';
  const canSend = ready && (body !== '' || files.length > 0);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    stopTyping();
    setDraft('');
    setFiles([]);
    setPicking(false);
    if (body) onSend(body);
    if (files.length > 0) onSendFiles(files, !body);
  }

  return (
    <form className="relative border-t border-slate-200 p-3" onSubmit={submit}>
      {picking && <EmojiPicker onClose={closePicker} onPick={addEmoji} />}
      {mode && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border-l-4 border-indigo-500 bg-slate-100 py-1 pr-1 pl-3">
          <div className="min-w-0 flex-1">{editing ? <span className="text-sm font-medium">Edit message</span> : <QuoteText quoted={quoteOf(mode.message)} userId={userId} />}</div>
          <IconButton icon={X} label={editing ? 'Cancel edit' : 'Cancel reply'} onClick={onCancelMode} />
        </div>
      )}
      {files.length > 0 && (
        <ul aria-label="Files to send" className="mb-2 flex max-h-32 flex-wrap gap-2 overflow-y-auto">
          {files.map((file, index) => (
            <li className="flex max-w-full items-center gap-2 rounded-lg bg-slate-100 py-1 pr-1 pl-3 text-sm" key={index}>
              <span className="max-w-48 truncate" title={file.name}>{file.name}</span>
              <span className="shrink-0 text-xs text-slate-500">{formatBytes(file.size)}</span>
              <IconButton icon={X} label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((_, position) => position !== index))} />
            </li>
          ))}
        </ul>
      )}
      {recording ? <VoiceRecorder onClose={() => setRecording(false)} onSend={(file) => onSendFiles([file], true)} /> : <div className="flex items-end gap-1">
        {!editing && <span className="pb-1"><IconButton icon={Plus} label="Add files" onClick={() => fileInput.current?.click()} /></span>}
        <span className="pb-1"><IconButton aria-expanded={picking} data-emoji-button icon={Smile} label="Emojis" onClick={() => setPicking(!picking)} /></span>
        <input aria-label="Choose files to send" className="hidden" multiple onChange={(event) => { addFiles([...event.target.files ?? []]); event.target.value = ''; }} ref={fileInput} type="file" />
        <textarea
          aria-label="Message"
          className={`max-h-36 min-h-10 resize-none field-sizing-content ${inputClass}`}
          maxLength={limits.messageLength}
          onChange={(event) => changeDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); } }}
          placeholder="Type a message"
          ref={textBox}
          rows={1}
          value={draft}
        />
        {ready && !canSend && !editing
          ? <Button aria-label="Record a voice message" className="ml-1 h-10" key="record" onClick={() => { setPicking(false); setRecording(true); }}><Mic className="size-4" /></Button>
          : <Button aria-label="Send" className="ml-1 h-10" disabled={!canSend} key="send" type="submit"><SendHorizontal className="size-4" /></Button>}
      </div>}
    </form>
  );
}
