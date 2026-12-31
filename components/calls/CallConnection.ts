import { iceServers } from './functions';
import type { Signal } from './types';

interface Handlers {
  onSignal: (signal: Signal) => void;
  onTrack: (stream: MediaStream, kind: string) => void;
  onState: (state: RTCPeerConnectionState) => void;
}

/** The direct connection between two browsers that carries sound and video (WebRTC). */
export class CallConnection {
  private readonly peer = new RTCPeerConnection({ iceServers: iceServers() });
  /** Candidates that arrived before the description they belong to. Null once they can be used directly. */
  private waiting: RTCIceCandidateInit[] | null = [];
  /** Signals are handled one at a time, in the order they arrive. */
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly stream: MediaStream, private readonly handlers: Handlers) {
    stream.getTracks().forEach((track) => this.peer.addTrack(track, stream));
    this.peer.onicecandidate = ({ candidate }) => { if (candidate) handlers.onSignal({ candidate: candidate.toJSON() }); };
    this.peer.ontrack = ({ streams, track }) => handlers.onTrack(streams[0], track.kind);
    this.peer.onconnectionstatechange = () => handlers.onState(this.peer.connectionState);
  }

  /** The caller starts, once the other person has answered. */
  offer(video: boolean): Promise<void> {
    return this.run(async () => {
      // Without a camera of its own, the caller can still see the other person.
      if (video && this.stream.getVideoTracks().length === 0) this.peer.addTransceiver('video', { direction: 'recvonly' });
      await this.describe('offer');
    });
  }

  receive(signal: Signal): Promise<void> {
    return this.run(async () => {
      if ('candidate' in signal) {
        if (this.waiting) this.waiting.push(signal.candidate);
        else await this.peer.addIceCandidate(signal.candidate);
        return;
      }
      await this.peer.setRemoteDescription(signal.description);
      const waiting = this.waiting ?? [];
      this.waiting = null;
      if (signal.description.type === 'offer') await this.describe('answer');
      for (const candidate of waiting) await this.peer.addIceCandidate(candidate);
    });
  }

  close(): void {
    this.peer.onicecandidate = null;
    this.peer.ontrack = null;
    this.peer.onconnectionstatechange = null;
    this.peer.close();
  }

  private async describe(type: 'offer' | 'answer'): Promise<void> {
    const { sdp = '' } = type === 'offer' ? await this.peer.createOffer() : await this.peer.createAnswer();
    await this.peer.setLocalDescription({ type, sdp });
    this.handlers.onSignal({ description: { type, sdp } });
  }

  private run(work: () => Promise<void>): Promise<void> {
    this.queue = this.queue.then(work).catch((error: unknown) => {
      if (this.peer.signalingState !== 'closed') console.error('Call signal failed', error);
    });
    return this.queue;
  }
}
