// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { record } from './recorder.js';

const track = () => ({ enabled: true, readyState: 'live', stop() { this.readyState = 'ended'; }, addEventListener() {} });
const stream = (sound, picture = []) => ({ getTracks: () => [...sound, ...picture], getAudioTracks: () => sound, getVideoTracks: () => picture });

function browser({ shared, microphone, broken }) {
  vi.stubGlobal('window', { MediaRecorder: class {} });
  vi.stubGlobal('AudioContext', class { constructor() { if (broken) throw new Error('no sound'); } });
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: async () => shared, getUserMedia: async () => { if (!microphone) throw new Error('blocked'); return microphone; } } });
}
afterEach(() => vi.unstubAllGlobals());

it('lets go of the microphone and the shared tab when a recording can’t start', async () => {
  const [voice, call, picture] = [track(), track(), track()];
  browser({ shared: stream([call], [picture]), microphone: stream([voice]), broken: true });
  await expect(record({ call: true })).rejects.toThrow('no sound');
  expect([voice, call, picture].map((t) => t.readyState)).toEqual(['ended', 'ended', 'ended']);
});

it('lets go of the shared tab when it has no sound, or the microphone is refused', async () => {
  const pictures = [track(), track()];
  browser({ shared: stream([], [pictures[0]]) });
  await expect(record({ call: true })).rejects.toThrow('sound wasn’t shared');
  const call = track();
  browser({ shared: stream([call], [pictures[1]]) });
  await expect(record({ call: true })).rejects.toThrow('blocked');
  expect([...pictures, call].map((t) => t.readyState)).toEqual(['ended', 'ended', 'ended']);
});
