'use client';

import { useEffect, useRef, useState } from 'react';
import { Maximize2, Mic, MicOff, Minimize2, Phone, PhoneOff, Users, Video, VideoOff, type LucideIcon } from 'lucide-react';
import { formatDuration } from '../chat/functions';
import { Avatar } from '../ui';
import { startRingtone } from './ringtone';
import { gridColumns } from './functions';
import type { Call, Participant } from './types';

/** A native dialog, so a call can be answered while another dialog is open. Made small, the page behind it can be used. */
export function CallScreen({ call, onAccept, onHangUp, onToggleMute, onToggleCamera }: {
  call: Call; onAccept: () => void; onHangUp: () => void; onToggleMute: () => void; onToggleCamera: () => void;
}) {
  const { name, isGroup, callerName, video, status, localStream, participants } = call;
  const [small, setSmall] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const incoming = status === 'incoming';
  const ringing = incoming || status === 'ringing';
  const hasCamera = Boolean(localStream?.getVideoTracks().length);
  const kind = `${isGroup ? 'group ' : ''}${video ? 'video' : 'voice'} call`;
  const camera = hasCamera && !call.cameraOff ? localStream : null;
  /** A group is shown as a grid as soon as someone has joined; a direct call fills the screen. */
  const grid = isGroup && participants.length > 0;
  const other = isGroup ? undefined : participants[0];
  const filled = other?.hasVideo ?? false;

  useEffect(() => {
    const element = dialog.current;
    if (small) element?.show();
    else element?.showModal();
    return () => element?.close();
  }, [small]);

  useEffect(() => (ringing ? startRingtone(incoming) : undefined), [incoming, ringing]);

  const size = small ? 'inset-auto right-4 bottom-4 z-40 h-52 w-72 rounded-2xl shadow-2xl'
    : incoming ? 'm-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl shadow-2xl' : 'inset-0 h-dvh max-h-none w-screen max-w-none';

  return (
    <dialog
      aria-label={incoming ? `Incoming ${kind} from ${callerName}` : isGroup ? `Group call: ${name}` : `${video ? 'Video' : 'Voice'} call with ${name}`}
      className={`fixed flex-col overflow-hidden bg-slate-900 text-white backdrop:bg-slate-950/50 open:flex ${size}`}
      onCancel={(event) => { event.preventDefault(); if (!incoming) setSmall(true); }}
      // Browsers let a second Escape close any dialog, but the call goes on.
      onClose={() => {
        const element = dialog.current;
        if (!element || element.open) return;
        if (small) element.show();
        else element.showModal();
      }}
      ref={dialog}
    >
      {other && <PersonVideo className="object-contain" person={other} />}
      {camera && !grid && (
        <StreamVideo className={`absolute z-10 -scale-x-100 rounded-lg bg-slate-800 object-cover shadow-lg ${small ? 'top-2 left-2 h-14 w-20' : 'top-4 right-4 h-20 w-28 sm:h-36 sm:w-52'}`} label="Your video" muted stream={camera} />
      )}

      {grid && (
        <>
          <p className={`px-4 text-center ${small ? 'pt-2 text-xs' : 'pt-3 text-sm'}`}><span className="font-semibold">{name}</span> · <span role="status"><CallStatusText call={call} /></span></p>
          <PeopleGrid camera={camera} participants={participants} small={small} />
        </>
      )}

      <div className={`${grid ? 'hidden' : 'flex'} relative min-h-0 flex-1 flex-col gap-3 p-4 text-center ${filled ? `justify-start ${small ? 'items-end' : 'items-start sm:items-center'}` : 'items-center justify-center'} ${incoming ? 'pt-8' : ''}`}>
        {!filled && <Avatar icon={isGroup ? Users : undefined} name={name} />}
        <div className={filled ? 'max-w-[60%] rounded-lg bg-slate-950/50 px-3 py-1' : ''}>
          <h2 className="font-semibold">{name}</h2>
          {!grid && <p className="text-sm text-slate-300" role="status">{incoming ? `${isGroup ? `${callerName}: incoming` : 'Incoming'} ${kind}…` : <CallStatusText call={call} />}</p>}
        </div>
      </div>

      <div className={`relative flex justify-center gap-4 ${small && grid ? 'p-2' : 'p-4 pb-6'}`}>
        {incoming ? (
          <>
            <CallButton color="red" icon={PhoneOff} label="Decline" onClick={onHangUp} />
            <CallButton color="green" icon={video ? Video : Phone} label="Accept" onClick={onAccept} />
          </>
        ) : (
          <>
            <CallButton icon={call.muted ? MicOff : Mic} label={call.muted ? 'Unmute' : 'Mute'} onClick={onToggleMute} pressed={call.muted} />
            {hasCamera && <CallButton icon={call.cameraOff ? VideoOff : Video} label={call.cameraOff ? 'Turn camera on' : 'Turn camera off'} onClick={onToggleCamera} pressed={call.cameraOff} />}
            <CallButton color="red" icon={PhoneOff} label="End call" onClick={onHangUp} />
            <CallButton icon={small ? Maximize2 : Minimize2} label={small ? 'Full screen' : 'Make small'} onClick={() => setSmall(!small)} />
          </>
        )}
      </div>
    </dialog>
  );
}

const statusText = { calling: 'Calling…', ringing: 'Ringing…', incoming: '', connecting: 'Connecting…' };

function CallStatusText({ call: { status, startedAt, isGroup, participants } }: { call: Call }) {
  const [now, setNow] = useState(startedAt ?? 0);
  useEffect(() => {
    if (startedAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  if (status !== 'connected') return statusText[status];
  if (!isGroup && participants[0]?.state === 'reconnecting') return 'Reconnecting…';
  return formatDuration(Math.max(0, Math.floor((now - (startedAt ?? now)) / 1000)));
}

/** Everyone in the call, including the user. */
function PeopleGrid({ participants, camera, small }: { participants: Participant[]; camera: MediaStream | null; small: boolean }) {
  const tiles = participants.length + 1;
  const columns = { '--narrow': gridColumns(tiles, true), '--wide': gridColumns(tiles, false) } as React.CSSProperties;
  return (
    <ul className={`grid min-h-0 flex-1 auto-rows-fr ${small ? 'grid-cols-[repeat(var(--wide),minmax(0,1fr))] gap-1 p-2' : 'grid-cols-[repeat(var(--narrow),minmax(0,1fr))] gap-2 p-3 sm:grid-cols-[repeat(var(--wide),minmax(0,1fr))]'}`} style={columns}>
      {participants.map((person) => (
        <Tile key={person.id} name={person.displayName} note={person.state === 'connected' ? '' : person.state === 'connecting' ? 'Connecting…' : 'Reconnecting…'} showAvatar={!person.hasVideo} small={small}>
          <PersonVideo className="object-cover" person={person} />
        </Tile>
      ))}
      <Tile name="You" showAvatar={!camera} small={small}>
        {camera && <StreamVideo className="absolute inset-0 size-full -scale-x-100 object-cover" label="Your video" muted stream={camera} />}
      </Tile>
    </ul>
  );
}

function Tile({ name, note = '', showAvatar, small, children }: { name: string; note?: string; showAvatar: boolean; small: boolean; children: React.ReactNode }) {
  return (
    <li className="relative grid min-h-0 place-items-center overflow-hidden rounded-xl bg-slate-800">
      {children}
      {showAvatar && !small && <Avatar name={name} />}
      <span className={`absolute bottom-1 left-1 max-w-[calc(100%-0.5rem)] truncate rounded bg-slate-950/60 px-1.5 ${small ? 'text-[0.625rem]' : 'py-0.5 text-xs'}`}>{name}{note && ` · ${note}`}</span>
    </li>
  );
}

/** Also plays the sound when there is no picture. */
function PersonVideo({ person, className }: { person: Participant; className: string }) {
  return <StreamVideo className={person.hasVideo ? `absolute inset-0 size-full ${className}` : 'absolute size-px opacity-0'} label={`Video of ${person.displayName}`} stream={person.stream} />;
}

function StreamVideo({ stream, label, className, muted = false }: { stream: MediaStream | null; label: string; className: string; muted?: boolean }) {
  const element = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (element.current) element.current.srcObject = stream; }, [stream]);
  return <video aria-label={label} autoPlay className={className} muted={muted} playsInline ref={element} />;
}

const colors = { red: 'bg-rose-600 hover:bg-rose-700', green: 'bg-emerald-600 hover:bg-emerald-700', gray: 'bg-slate-700 hover:bg-slate-600' };

function CallButton({ icon: Icon, label, color = 'gray', pressed, onClick }: {
  icon: LucideIcon; label: string; color?: keyof typeof colors; pressed?: boolean; onClick: () => void;
}) {
  return (
    <button aria-label={label} aria-pressed={pressed} className={`grid size-12 place-items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${pressed ? 'bg-white text-slate-900' : colors[color]}`} onClick={onClick} title={label} type="button">
      <Icon className="size-5" />
    </button>
  );
}
