import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CallProvider, useCalls } from '../../../components/calls/CallProvider';
import { auth, resetAuth } from '../helpers/auth-mock';
import { FakeSocket } from '../helpers/fake-socket';
import { deferred, member } from '../helpers/fixtures';
import { notify } from '../helpers/toast-mock';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));

class FakeTrack { enabled = true; stop = vi.fn(); constructor(readonly kind: string) {} }
class FakeStream {
  readonly tracks: FakeTrack[];
  constructor(...kinds: string[]) { this.tracks = kinds.map((kind) => new FakeTrack(kind)); }
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks.filter(({ kind }) => kind === 'audio'); }
  getVideoTracks() { return this.tracks.filter(({ kind }) => kind === 'video'); }
}
class FakePeer {
  static last: FakePeer;
  static all: FakePeer[] = [];
  connectionState = 'new';
  signalingState = 'stable';
  onicecandidate: ((event: object) => void) | null = null;
  ontrack: ((event: object) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  addTrack = vi.fn();
  addTransceiver = vi.fn();
  addIceCandidate = vi.fn();
  setLocalDescription = vi.fn();
  setRemoteDescription = vi.fn();
  createOffer = vi.fn(async () => ({ sdp: 'my offer' }));
  createAnswer = vi.fn(async () => ({ sdp: 'my answer' }));
  close = vi.fn();
  constructor() { FakePeer.last = this; FakePeer.all.push(this); }
  async become(state: string) { this.connectionState = state; await act(async () => { this.onconnectionstatechange?.(); }); }
}

const pat = { id: 'peer', displayName: 'Pat Peer' };
let socket: FakeSocket;
let stream: FakeStream;
let getUserMedia: ReturnType<typeof vi.fn>;

beforeEach(() => {
  resetAuth();
  FakePeer.all = [];
  socket = new FakeSocket();
  auth.openSocket.mockReturnValue(socket.asSocket());
  socket.emitWithAck.mockResolvedValue({ ok: true, callId: 'call', ringing: true, video: true, participants: [] });
  stream = new FakeStream('audio', 'video');
  getUserMedia = vi.fn(async () => stream);
  vi.stubGlobal('navigator', Object.create(navigator, { mediaDevices: { value: { getUserMedia } } }));
  vi.stubGlobal('RTCPeerConnection', FakePeer);
});

function Dialer() {
  const { inCall, ongoing, startCall } = useCalls();
  return (
    <>
      <button onClick={() => startCall({ conversationId: 'c1', name: 'Pat Peer', isGroup: false, video: true })} type="button">{inCall ? 'busy' : 'dial'}</button>
      <button onClick={() => startCall({ conversationId: 'g1', name: 'Team', isGroup: true, video: true })} type="button">dial group</button>
      <output>{JSON.stringify([...ongoing])}</output>
    </>
  );
}
const show = () => render(<CallProvider><Dialer /></CallProvider>);
const click = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const dial = async () => { show(); await click('dial'); };
const ring = async (callId = 'call') => { await socket.receive('call:incoming', { callId, caller: pat, groupName: null, video: true }); };
/** The status inside the call screen, not the list of ongoing calls. */
const status = () => within(screen.getByRole('dialog')).getByRole('status');
const signals = () => socket.emit.mock.calls.filter(([event]) => event === 'call:signal').map(([, payload]) => payload.signal);
const expectEnded = () => {
  expect(screen.queryByRole('dialog')).toBeNull();
  stream.tracks.forEach((track) => expect(track.stop).toHaveBeenCalled());
};

describe('calling someone', () => {
  test('rings, sends an offer once answered, and shows the other person', async () => {
    await dial();
    expect(socket.emitWithAck).toHaveBeenCalledWith('call:start', { conversationId: 'c1', video: true });
    expect(screen.getByRole('dialog', { name: 'Video call with Pat Peer' })).toHaveTextContent('Ringing…');
    expect(screen.getByText('busy')).toBeInTheDocument();
    await socket.receive('call:joined', { callId: 'call', user: pat });
    expect(signals()).toEqual([{ description: { type: 'offer', sdp: 'my offer' } }]);
    FakePeer.last.onicecandidate!({ candidate: { toJSON: () => ({ candidate: 'mine' }) } });
    FakePeer.last.onicecandidate!({ candidate: null });
    expect(signals()).toHaveLength(2);
    await socket.receive('call:signal', { callId: 'call', from: 'peer', signal: { description: { type: 'answer', sdp: 'theirs' } } });
    expect(FakePeer.last.setRemoteDescription).toHaveBeenCalledWith({ type: 'answer', sdp: 'theirs' });
    expect(FakePeer.last.createAnswer).not.toHaveBeenCalled();
    const remote = new FakeStream('audio', 'video');
    act(() => { FakePeer.last.ontrack!({ streams: [remote], track: remote.tracks[1] }); });
    await FakePeer.last.become('connected');
    expect(status()).toHaveTextContent('0:00');
    expect((screen.getByLabelText('Video of Pat Peer') as HTMLVideoElement).srcObject).toBe(remote);
    await FakePeer.last.become('disconnected');
    expect(status()).toHaveTextContent('Reconnecting…');
  });

  test('mute, camera, size and hanging up', async () => {
    await dial();
    await click('Mute');
    expect(stream.tracks.map(({ enabled }) => enabled)).toEqual([false, true]);
    await click('Unmute');
    await click('Turn camera off');
    expect(stream.tracks.map(({ enabled }) => enabled)).toEqual([true, false]);
    expect(screen.queryByLabelText('Your video')).toBeNull();
    await click('Make small');
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeInTheDocument();
    await click('End call');
    expect(socket.emit).toHaveBeenCalledWith('call:end', { callId: 'call' });
    expectEnded();
  });

  test('without a camera the other person can still be seen', async () => {
    stream = new FakeStream('audio');
    await dial();
    await socket.receive('call:joined', { callId: 'call', user: pat });
    expect(FakePeer.last.addTransceiver).toHaveBeenCalledWith('video', { direction: 'recvonly' });
    expect(screen.queryByRole('button', { name: 'Turn camera off' })).toBeNull();
  });

  test('conflict: a busy person is reported', async () => {
    socket.emitWithAck.mockResolvedValue({ ok: false, error: { code: 'USER_BUSY', message: 'Pat Peer is on another call.' } });
    await dial();
    expect(notify).toHaveBeenCalledWith('error', 'Pat Peer is on another call.');
    expectEnded();
  });

  test('a blocked microphone is explained and nobody is called', async () => {
    getUserMedia.mockRejectedValue(new Error('denied'));
    await dial();
    expect(notify).toHaveBeenCalledWith('error', 'Allow the microphone in your browser to make calls.');
    expect(socket.emitWithAck).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('conflict: a call cancelled before the server answered is still ended there', async () => {
    const reply = deferred<object>();
    socket.emitWithAck.mockReturnValue(reply.promise);
    await dial();
    await click('End call');
    expect(socket.emit).not.toHaveBeenCalled();
    await act(async () => { reply.resolve({ ok: true, callId: 'late', ringing: true, video: true, participants: [] }); });
    expect(socket.emit).toHaveBeenCalledWith('call:end', { callId: 'late' });
    expectEnded();
  });

  test('conflict: a call cancelled while the camera opens switches the camera off again', async () => {
    const opening = deferred<FakeStream>();
    getUserMedia.mockReturnValue(opening.promise);
    await dial();
    await click('End call');
    await act(async () => { opening.resolve(stream); });
    expect(socket.emitWithAck).not.toHaveBeenCalled();
    expectEnded();
  });

  test.each([['declined', 'Pat Peer declined the call.'], ['no-answer', 'Pat Peer did not answer.']])('%s is shown', async (reason, text) => {
    await dial();
    await socket.receive('call:ended', { callId: 'other', reason });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await socket.receive('call:ended', { callId: 'call', reason });
    expect(notify).toHaveBeenCalledWith('error', text);
    expectEnded();
  });

  test('a connection that cannot be made ends the call', async () => {
    await dial();
    await socket.receive('call:joined', { callId: 'call', user: pat });
    await FakePeer.last.become('failed');
    expect(notify).toHaveBeenCalledWith('error', expect.stringContaining('Could not connect to Pat Peer.'));
    expect(FakePeer.last.close).toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith('call:end', { callId: 'call' });
    expectEnded();
  });

  test('losing the server ends the call', async () => {
    await dial();
    await socket.receive('disconnect');
    expect(notify).toHaveBeenCalledWith('error', expect.stringContaining('connection to the server was lost'));
    expectEnded();
  });
});

describe('being called', () => {
  test('accepting answers the offer, and early candidates wait for it', async () => {
    show();
    await ring();
    expect(screen.getByRole('dialog', { name: 'Incoming video call from Pat Peer' })).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    socket.emitWithAck.mockResolvedValue({ ok: true, participants: [pat] });
    await click('Accept');
    expect(socket.emitWithAck).toHaveBeenCalledWith('call:accept', { callId: 'call' });
    await socket.receive('call:signal', { callId: 'call', from: 'peer', signal: { candidate: { candidate: 'early' } } });
    expect(FakePeer.last.addIceCandidate).not.toHaveBeenCalled();
    await socket.receive('call:signal', { callId: 'call', from: 'peer', signal: { description: { type: 'offer', sdp: 'theirs' } } });
    expect(signals()).toEqual([{ description: { type: 'answer', sdp: 'my answer' } }]);
    await socket.receive('call:signal', { callId: 'call', from: 'peer', signal: { candidate: { candidate: 'late' } } });
    expect(FakePeer.last.addIceCandidate.mock.calls).toEqual([[{ candidate: 'early' }], [{ candidate: 'late' }]]);
  });

  test('declining does not open the camera', async () => {
    show();
    await ring();
    await click('Decline');
    expect(socket.emit).toHaveBeenCalledWith('call:end', { callId: 'call' });
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a missed call is reported, one answered in another tab is not', async () => {
    show();
    await ring();
    await socket.receive('call:ended', { callId: 'call', reason: 'answered-elsewhere' });
    expect(notify).not.toHaveBeenCalled();
    await ring('second');
    await socket.receive('call:ended', { callId: 'second', reason: 'cancelled' });
    expect(notify).toHaveBeenCalledWith('error', 'Missed call from Pat Peer.');
  });

  test('conflict: when both people call at once, the call that was first rings', async () => {
    const reply = deferred<object>();
    socket.emitWithAck.mockReturnValue(reply.promise);
    await dial();
    await ring('first');
    await act(async () => { reply.resolve({ ok: false, error: { code: 'ALREADY_IN_CALL', message: 'You are already in a call.' } }); });
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
  });
});

test('without the chat module there is no connection, and losing it ends a call', async () => {
  auth.user = { ...member, chatEnabled: false };
  const view = show();
  expect(auth.openSocket).not.toHaveBeenCalled();
  auth.user = member;
  view.rerender(<CallProvider><Dialer /></CallProvider>);
  await click('dial');
  auth.user = { ...member, chatEnabled: false };
  view.rerender(<CallProvider><Dialer /></CallProvider>);
  expect(socket.disconnect).toHaveBeenCalled();
  expectEnded();
});

describe('group calls', () => {
  const quinn = { id: 'quinn', displayName: 'Quinn' };
  const sent = () => socket.emit.mock.calls.filter(([event]) => event === 'call:signal').map(([, { to, signal }]) => [to, signal.description?.type]);
  const names = () => screen.getAllByRole('listitem').map((item) => item.lastElementChild!.textContent);
  const offer = (from: string) => socket.receive('call:signal', { callId: 'call', from, signal: { description: { type: 'offer', sdp: from } } });

  test('everyone who joins gets an own connection, and leaving closes only that one', async () => {
    show();
    await click('dial group');
    expect(screen.getByRole('dialog', { name: 'Group call: Team' })).toHaveTextContent('Ringing…');
    await socket.receive('call:joined', { callId: 'call', user: pat });
    await socket.receive('call:joined', { callId: 'call', user: quinn });
    expect(sent()).toEqual([['peer', 'offer'], ['quinn', 'offer']]);
    const [first, second] = FakePeer.all;
    await first.become('connected');
    expect(names()).toEqual(['Pat Peer', 'Quinn · Connecting…', 'You']);
    expect(status()).toHaveTextContent('0:00');
    await second.become('connected');
    await second.become('disconnected');
    expect(names()).toEqual(['Pat Peer', 'Quinn · Reconnecting…', 'You']);
    await socket.receive('call:left', { callId: 'call', userId: 'peer' });
    expect(first.close).toHaveBeenCalled();
    expect(second.close).not.toHaveBeenCalled();
    expect(names()).toEqual(['Quinn · Reconnecting…', 'You']);
    await click('End call');
    expect(second.close).toHaveBeenCalled();
    expectEnded();
  });

  test('a newcomer waits for offers and answers each of them', async () => {
    socket.emitWithAck.mockResolvedValue({ ok: true, callId: 'call', ringing: false, video: true, participants: [pat, quinn] });
    show();
    await click('dial group');
    expect(names()).toEqual(['Pat Peer · Connecting…', 'Quinn · Connecting…', 'You']);
    expect(FakePeer.all).toHaveLength(0);
    await offer('quinn');
    await offer('peer');
    expect(sent()).toEqual([['quinn', 'answer'], ['peer', 'answer']]);
    expect(FakePeer.all).toHaveLength(2);
  });

  test('conflict: a person who cannot be reached is dropped, and their late signals do not bring them back', async () => {
    show();
    await click('dial group');
    await socket.receive('call:joined', { callId: 'call', user: pat });
    await socket.receive('call:joined', { callId: 'call', user: quinn });
    await FakePeer.all[0].become('failed');
    expect(notify).toHaveBeenCalledWith('error', expect.stringContaining('Could not connect to Pat Peer.'));
    await socket.receive('call:signal', { callId: 'call', from: 'peer', signal: { candidate: { candidate: 'late' } } });
    expect(names()).toEqual(['Quinn · Connecting…', 'You']);
    expect(FakePeer.all).toHaveLength(2);
    await socket.receive('call:joined', { callId: 'call', user: pat });
    expect(names()).toEqual(['Quinn · Connecting…', 'Pat Peer · Connecting…', 'You']);
  });

  test('an incoming call names the caller and the group', async () => {
    show();
    await socket.receive('call:incoming', { callId: 'call', caller: pat, groupName: 'Team', video: false });
    const dialog = screen.getByRole('dialog', { name: 'Incoming group voice call from Pat Peer' });
    expect(dialog).toHaveTextContent('Team');
    expect(dialog).toHaveTextContent('Pat Peer: incoming group voice call…');
    await socket.receive('call:ended', { callId: 'call', reason: 'no-answer' });
    expect(notify).toHaveBeenCalledWith('error', 'Missed group call in Team.');
  });

  test('ongoing calls are known until they end or the connection is lost', async () => {
    show();
    const list = () => JSON.parse(screen.getByRole('status').textContent!);
    const call = { video: true, count: 2 };
    await socket.receive('call:ongoing', { conversationId: 'g1', call });
    await socket.receive('call:ongoing', { conversationId: 'g2', call });
    await socket.receive('call:ongoing', { conversationId: 'g1', call: null });
    expect(list()).toEqual([['g2', call]]);
    await socket.receive('disconnect');
    expect(list()).toEqual([]);
  });
});
