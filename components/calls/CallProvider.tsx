'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { socketEvents, socketNamespaces, timing } from '../../constants/app';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { ApiError, errorMessage } from '../../services/api-error';
import { canUseModule } from '../../utils/access';
import type { SocketReply } from '../chat/types';
import { CallConnection } from './CallConnection';
import { CallScreen } from './CallScreen';
import { endMessage, openMedia, withParticipant } from './functions';
import type { Call, EndReason, OngoingCall, Participant, Person, Signal } from './types';

interface CallTarget {
  conversationId: string;
  /** The other person, or the group. */
  name: string;
  isGroup: boolean;
  video: boolean;
}

interface CallsContextValue {
  inCall: boolean;
  /** Calls going on in the user's groups, by conversation id. */
  ongoing: ReadonlyMap<string, OngoingCall>;
  /** Joins the call of a group when there is one already. */
  startCall: (target: CallTarget) => void;
}

const CallsContext = createContext<CallsContextValue>({ inCall: false, ongoing: new Map(), startCall: () => undefined });
export const useCalls = () => useContext(CallsContext);

/** The parts of the current call that are not shown. The object itself identifies the call while something is awaited. */
interface Session {
  /** Null until the server has accepted an outgoing call. */
  id: string | null;
  name: string;
  isGroup: boolean;
  video: boolean;
  status: Call['status'];
  stream: MediaStream | null;
  /** One connection per other person. */
  connections: Map<string, CallConnection>;
  /** People who could not be reached. Signals of theirs that are still on the way are ignored. */
  unreachable: Set<string>;
}

const newSession = (target: Pick<Session, 'name' | 'isGroup' | 'video' | 'status'>, id: string | null = null): Session =>
  ({ ...target, id, stream: null, connections: new Map(), unreachable: new Set() });

/** Rings on every page, and keeps a call going while the user moves between pages. */
export function CallProvider({ children }: { children: React.ReactNode }) {
  const { user, openSocket } = useAuth();
  const notify = useToast();
  const [call, setCall] = useState<Call | null>(null);
  const [ongoing, setOngoing] = useState<ReadonlyMap<string, OngoingCall>>(new Map());
  const socketRef = useRef<Socket | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const enabled = user !== null && canUseModule(user, 'chatEnabled');
  const userId = user?.id;

  const update = useCallback((session: Session, changes: Partial<Call>) => {
    if (sessionRef.current !== session) return;
    if (changes.status) session.status = changes.status;
    setCall((current) => current && { ...current, ...changes });
  }, []);

  const updateParticipant = useCallback((session: Session, id: string, changes: Partial<Participant>) => {
    if (sessionRef.current !== session) return;
    setCall((current) => current && { ...current, participants: withParticipant(current.participants, id, changes) });
  }, []);

  const begin = useCallback((session: Session, callerName = '') => {
    sessionRef.current = session;
    const { name, isGroup, video, status } = session;
    setCall({
      name, isGroup, callerName, video, status, muted: false, cameraOff: false, localStream: null, participants: [], startedAt: null,
    });
  }, []);

  /** Switches off the microphone and camera and closes the call screen. */
  const close = useCallback((session: Session) => {
    session.connections.forEach((connection) => connection.close());
    session.connections.clear();
    session.stream?.getTracks().forEach((track) => track.stop());
    if (sessionRef.current !== session) return;
    sessionRef.current = null;
    setCall(null);
  }, []);

  const send = useCallback(async <T,>(event: string, payload: object): Promise<T> => {
    const socket = socketRef.current;
    if (!socket) throw new Error('Not connected.');
    const reply = await socket.timeout(timing.messageAckTimeout).emitWithAck(event, payload) as SocketReply<T>;
    if (!reply.ok) throw new ApiError(0, reply.error.code, reply.error.message);
    return reply;
  }, []);

  const hangUp = useCallback((session: Session) => {
    if (session.id) socketRef.current?.emit(socketEvents.callEnd, { callId: session.id });
    close(session);
  }, [close]);

  const disconnect = useCallback((session: Session, id: string) => {
    session.connections.get(id)?.close();
    session.connections.delete(id);
    if (sessionRef.current !== session) return;
    setCall((current) => current && { ...current, participants: current.participants.filter((person) => person.id !== id) });
  }, []);

  /** Prepares the connection to one person. The name is added later when it is not known yet. */
  const connect = useCallback((session: Session, stream: MediaStream, id: string, displayName?: string) => {
    updateParticipant(session, id, displayName === undefined ? {} : { displayName });
    const connection = new CallConnection(stream, {
      onSignal: (signal) => socketRef.current?.emit(socketEvents.callSignal, { callId: session.id, to: id, signal }),
      onTrack: (remoteStream, kind) => updateParticipant(session, id, { stream: remoteStream, ...(kind === 'video' && { hasVideo: true }) }),
      onState: (state) => {
        if (state === 'connected') {
          updateParticipant(session, id, { state: 'connected' });
          update(session, { status: 'connected' });
          setCall((current) => current && { ...current, startedAt: current.startedAt ?? Date.now() });
        } else if (state === 'disconnected') updateParticipant(session, id, { state: 'reconnecting' });
        else if (state === 'failed') {
          notify('error', `Could not connect to ${displayName ?? (session.isGroup ? 'someone in the call' : session.name)}. Check that all devices are on the same network.`);
          session.unreachable.add(id);
          if (session.isGroup) disconnect(session, id);
          else hangUp(session);
        }
      },
    });
    session.connections.set(id, connection);
    return connection;
  }, [disconnect, hangUp, notify, update, updateParticipant]);

  /** The people who are in the call already will send an offer. */
  const enter = useCallback((session: Session, participants: Person[]) => {
    participants.forEach(({ id, displayName }) => updateParticipant(session, id, { displayName }));
  }, [updateParticipant]);

  /** Opens the microphone and camera. Null when the call ended in the meantime. */
  const openStream = useCallback(async (session: Session): Promise<MediaStream | null> => {
    const stream = await openMedia(session.video, session.isGroup);
    session.stream = stream;
    if (sessionRef.current !== session) {
      close(session);
      return null;
    }
    update(session, { localStream: stream });
    return stream;
  }, [close, update]);

  const fail = useCallback((session: Session, cause: unknown) => {
    if (sessionRef.current !== session) return;
    notify('error', errorMessage(cause, cause instanceof Error && !(cause instanceof ApiError) ? cause.message : 'The call could not be started.'));
    hangUp(session);
  }, [hangUp, notify]);

  const startCall = useCallback(async ({ conversationId, ...target }: CallTarget) => {
    if (sessionRef.current) return;
    const session = newSession({ ...target, status: 'calling' });
    begin(session);
    try {
      if (!await openStream(session)) return;
      const { callId, video, ringing, participants } = await send<{ callId: string; video: boolean; ringing: boolean; participants: Person[] }>(
        socketEvents.callStart, { conversationId, video: target.video },
      );
      session.id = callId;
      session.video = video; // Someone else may have started a call of the other kind first.
      if (sessionRef.current !== session) {
        socketRef.current?.emit(socketEvents.callEnd, { callId }); // Cancelled before the server had answered.
        return;
      }
      update(session, { video, ...(participants.length > 0 ? { status: 'connecting' } : ringing && { status: 'ringing' }) });
      enter(session, participants);
    } catch (cause) {
      fail(session, cause);
    }
  }, [begin, enter, fail, openStream, send, update]);

  async function accept() {
    const session = sessionRef.current;
    if (!session || session.status !== 'incoming') return;
    update(session, { status: 'connecting' });
    try {
      if (!await openStream(session)) return;
      enter(session, (await send<{ participants: Person[] }>(socketEvents.callAccept, { callId: session.id })).participants);
    } catch (cause) {
      fail(session, cause);
    }
  }

  function toggle(kind: 'audio' | 'video') {
    const session = sessionRef.current;
    if (!session?.stream || !call) return;
    const enable = kind === 'audio' ? call.muted : call.cameraOff;
    const tracks = kind === 'audio' ? session.stream.getAudioTracks() : session.stream.getVideoTracks();
    tracks.forEach((track) => { track.enabled = enable; });
    update(session, kind === 'audio' ? { muted: !enable } : { cameraOff: !enable });
  }

  useEffect(() => {
    if (!enabled || !userId) return;
    const socket = openSocket(socketNamespaces.calls);
    socketRef.current = socket;
    const current = (callId: string) => (sessionRef.current?.id === callId ? sessionRef.current : null);

    socket.on(socketEvents.callIncoming, (event: { callId: string; caller: Person; groupName: string | null; video: boolean }) => {
      const busy = sessionRef.current;
      if (busy?.id) return;
      // Someone else called at the same moment, and their call was first.
      if (busy) close(busy);
      const { callId, caller, groupName, video } = event;
      begin(newSession({ name: groupName ?? caller.displayName, isGroup: groupName !== null, video, status: 'incoming' }, callId), caller.displayName);
    });
    socket.on(socketEvents.callJoined, ({ callId, user: person }: { callId: string; user: Person }) => {
      const session = current(callId);
      if (!session?.stream) return;
      session.unreachable.delete(person.id);
      if (session.status !== 'connected') update(session, { status: 'connecting' });
      void connect(session, session.stream, person.id, person.displayName).offer(session.video);
    });
    socket.on(socketEvents.callSignal, ({ callId, from, signal }: { callId: string; from: string; signal: Signal }) => {
      const session = current(callId);
      if (!session?.stream || session.unreachable.has(from)) return;
      const connection = session.connections.get(from) ?? connect(session, session.stream, from);
      void connection.receive(signal);
    });
    socket.on(socketEvents.callLeft, ({ callId, userId: id }: { callId: string; userId: string }) => {
      const session = current(callId);
      if (session) disconnect(session, id);
    });
    socket.on(socketEvents.callOngoing, (event: { conversationId: string; call: OngoingCall | null }) => {
      setOngoing((calls) => {
        const next = new Map(calls);
        if (event.call) next.set(event.conversationId, event.call);
        else next.delete(event.conversationId);
        return next;
      });
    });
    socket.on(socketEvents.callEnded, ({ callId, reason }: { callId: string; reason: EndReason }) => {
      const session = current(callId);
      if (!session) return;
      const message = endMessage(reason, session);
      if (message) notify('error', message);
      close(session);
    });
    // The server ends the call of a page that disconnects.
    socket.on('disconnect', () => {
      setOngoing(new Map()); // Sent again after reconnecting.
      const session = sessionRef.current;
      if (!session) return;
      if (session.status !== 'incoming') notify('error', 'The call ended because the connection to the server was lost.');
      close(session);
    });

    return () => {
      if (sessionRef.current) hangUp(sessionRef.current);
      socket.off();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [begin, close, connect, disconnect, enabled, hangUp, notify, openSocket, update, userId]);

  const inCall = call !== null;
  const value = useMemo(() => ({ inCall, ongoing, startCall: (target: CallTarget) => void startCall(target) }), [inCall, ongoing, startCall]);

  return (
    <CallsContext.Provider value={value}>
      {children}
      {call && (
        <CallScreen
          call={call}
          onAccept={accept}
          onHangUp={() => { if (sessionRef.current) hangUp(sessionRef.current); }}
          onToggleCamera={() => toggle('video')}
          onToggleMute={() => toggle('audio')}
        />
      )}
    </CallsContext.Provider>
  );
}
