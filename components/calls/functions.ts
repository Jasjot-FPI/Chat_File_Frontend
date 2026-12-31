import type { Call, EndReason, Participant } from './types';

/**
 * Servers that help two browsers find each other, as JSON. None are needed when both are on the same network.
 * Over the internet a STUN server is needed, and a TURN server for strict networks.
 */
export function iceServers(json = process.env.NEXT_PUBLIC_ICE_SERVERS): RTCIceServer[] {
  if (!json) return [];
  try {
    const servers: unknown = JSON.parse(json);
    return Array.isArray(servers) ? servers : [];
  } catch {
    return [];
  }
}

/** Opens the microphone, and the camera for a video call. Without a usable camera the call continues with sound only. */
export async function openMedia(video: boolean, isGroup: boolean): Promise<MediaStream> {
  if (!navigator.mediaDevices) throw new Error('Calls only work on HTTPS or localhost. Open the https:// address of the app.');
  if (video) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: true,
        // In a group the video is sent once per person, so a smaller picture keeps it smooth.
        video: { facingMode: 'user', ...(isGroup && { width: { ideal: 640 }, height: { ideal: 480 } }) },
      });
    } catch { /* Try again without the camera. */ }
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new Error('Allow the microphone in your browser to make calls.');
  }
}

/** What to tell the user when a call ends. Null when it needs no explanation. */
export function endMessage(reason: EndReason, { status, name, isGroup }: Pick<Call, 'status' | 'name' | 'isGroup'>): string | null {
  if (status === 'incoming') {
    if (reason !== 'cancelled' && reason !== 'no-answer') return null;
    return isGroup ? `Missed group call in ${name}.` : `Missed call from ${name}.`;
  }
  if (isGroup) return reason === 'no-answer' ? 'Nobody joined the call.' : null;
  if (reason === 'declined') return `${name} declined the call.`;
  if (reason === 'no-answer') return `${name} did not answer.`;
  if (reason === 'disconnected') return `The connection to ${name} was lost.`;
  return null;
}

/** Changes a participant, or adds them when they are new. */
export function withParticipant(participants: Participant[], id: string, changes: Partial<Participant>): Participant[] {
  if (participants.some((person) => person.id === id)) return participants.map((person) => (person.id === id ? { ...person, ...changes } : person));
  return [...participants, { id, displayName: '', stream: null, hasVideo: false, state: 'connecting', ...changes }];
}

/** Columns of the picture grid, for a wide and a narrow screen. */
export function gridColumns(tiles: number, narrow: boolean): number {
  if (narrow) return tiles <= 2 ? 1 : 2;
  return tiles <= 1 ? 1 : tiles <= 4 ? 2 : 3;
}
