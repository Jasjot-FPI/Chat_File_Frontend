import { afterEach, describe, expect, test, vi } from 'vitest';
import { endMessage, gridColumns, iceServers, openMedia, withParticipant } from '../../../components/calls/functions';

afterEach(() => { vi.unstubAllGlobals(); });
const media = (getUserMedia: unknown) => vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });

test('iceServers reads a JSON list and ignores anything else', () => {
  expect(iceServers('[{"urls":"stun:a"}]')).toEqual([{ urls: 'stun:a' }]);
  expect([iceServers(''), iceServers('{}'), iceServers('nope')]).toEqual([[], [], []]);
});

describe('openMedia', () => {
  test('asks for the camera only in a video call', async () => {
    const open = vi.fn().mockResolvedValue('stream');
    media(open);
    await openMedia(false, false);
    expect(open).toHaveBeenLastCalledWith({ audio: true });
    await openMedia(true, false);
    expect(open).toHaveBeenLastCalledWith({ audio: true, video: { facingMode: 'user' } });
    await openMedia(true, true);
    expect(open).toHaveBeenLastCalledWith({ audio: true, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
  });

  test('conflict: continues with sound when the camera is missing or in use', async () => {
    media(vi.fn().mockRejectedValueOnce(new Error('no camera')).mockResolvedValue('sound'));
    await expect(openMedia(true, false)).resolves.toBe('sound');
  });

  test('explains a blocked microphone and an insecure address', async () => {
    media(vi.fn().mockRejectedValue(new Error('denied')));
    await expect(openMedia(true, false)).rejects.toThrow('Allow the microphone');
    vi.stubGlobal('navigator', {});
    await expect(openMedia(false, false)).rejects.toThrow('HTTPS');
  });
});

describe('endMessage', () => {
  const pat = { name: 'Pat', isGroup: false };
  const team = { name: 'Team', isGroup: true };
  test('explains only what the user did not do', () => {
    expect(endMessage('cancelled', { ...pat, status: 'incoming' })).toBe('Missed call from Pat.');
    expect(endMessage('answered-elsewhere', { ...pat, status: 'incoming' })).toBeNull();
    expect(endMessage('declined', { ...pat, status: 'ringing' })).toBe('Pat declined the call.');
    expect(endMessage('no-answer', { ...pat, status: 'ringing' })).toBe('Pat did not answer.');
    expect(endMessage('disconnected', { ...pat, status: 'connected' })).toBe('The connection to Pat was lost.');
    expect(endMessage('hangup', { ...pat, status: 'connected' })).toBeNull();
  });
  test('names the group instead of a person', () => {
    expect(endMessage('no-answer', { ...team, status: 'incoming' })).toBe('Missed group call in Team.');
    expect(endMessage('declined', { ...team, status: 'incoming' })).toBeNull();
    expect(endMessage('no-answer', { ...team, status: 'ringing' })).toBe('Nobody joined the call.');
    expect(endMessage('hangup', { ...team, status: 'connected' })).toBeNull();
  });
});

test('withParticipant adds someone new and changes someone known', () => {
  const [pat] = withParticipant([], 'pat', { displayName: 'Pat' });
  expect(pat).toEqual({ id: 'pat', displayName: 'Pat', stream: null, hasVideo: false, state: 'connecting' });
  expect(withParticipant([pat], 'pat', { state: 'connected' })).toEqual([{ ...pat, state: 'connected' }]);
});

test('gridColumns fits everyone on wide and narrow screens', () => {
  expect([1, 2, 4, 5, 8].map((tiles) => gridColumns(tiles, false))).toEqual([1, 2, 2, 3, 3]);
  expect([1, 2, 3, 8].map((tiles) => gridColumns(tiles, true))).toEqual([1, 1, 2, 2]);
});
