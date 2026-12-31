export interface Person {
  id: string;
  displayName: string;
}

/** What two browsers exchange to connect to each other. */
export type Signal =
  | { description: { type: 'offer' | 'answer'; sdp: string } }
  | { candidate: RTCIceCandidateInit };

export type CallStatus = 'calling' | 'ringing' | 'incoming' | 'connecting' | 'connected';

/** Someone else in the call. */
export interface Participant extends Person {
  stream: MediaStream | null;
  hasVideo: boolean;
  state: 'connecting' | 'connected' | 'reconnecting';
}

export interface Call {
  /** The other person, or the group. */
  name: string;
  isGroup: boolean;
  /** Who is calling, for an incoming call. */
  callerName: string;
  video: boolean;
  status: CallStatus;
  muted: boolean;
  cameraOff: boolean;
  localStream: MediaStream | null;
  participants: Participant[];
  /** Milliseconds, once the first two people are connected. */
  startedAt: number | null;
}

/** A call going on in a group, which its members can join. */
export interface OngoingCall {
  video: boolean;
  count: number;
}

export type EndReason = 'hangup' | 'declined' | 'cancelled' | 'no-answer' | 'disconnected' | 'answered-elsewhere';
