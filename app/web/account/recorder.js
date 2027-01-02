/** One recording from this device's microphone, and from a video call in another tab if that is asked for. The sound stays in memory until it is sent. */

const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

export function microphoneProblem(error) {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'The microphone is blocked. Allow it for this site in your browser settings, then try again.';
  if (name === 'NotFoundError') return 'No microphone was found. Plug one in, or import a recording.';
  return 'The microphone couldn’t be started. Close other apps that use it, then try again.';
}

/** The sound of the tab that holds the call. Browsers only share it together with the picture, which nobody looks at. */
async function callSound() {
  let shared;
  try {
    shared = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 1 }, audio: { suppressLocalAudioPlayback: false }, systemAudio: 'include', selfBrowserSurface: 'exclude',
    });
  } catch {
    throw new CallProblem('The recording didn’t start, because no tab was shared. Choose the tab with your call, then press Share.');
  }
  for (const track of shared.getVideoTracks()) track.enabled = false;
  if (!shared.getAudioTracks().length) {
    shared.getTracks().forEach((track) => track.stop());
    throw new CallProblem('The call’s sound wasn’t shared. Use Chrome or Edge, choose the tab with your call, and turn on “Also share tab audio”.');
  }
  return shared;
}

export class CallProblem extends Error {}

export async function record({ onSound, onLost, call = false, onCallLost = () => {}, onPart = () => {} }) {
  if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('unsupported');
  // First, because a browser only asks for this straight after a click.
  const shared = call ? await callSound() : null;
  let microphone;
  try {
    // In a call, the other person also comes out of the speakers, and would be heard twice.
    microphone = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: call, noiseSuppression: true } });
  } catch (error) {
    shared?.getTracks().forEach((track) => track.stop());
    throw error;
  }
  const release = () => { for (const track of [...microphone.getTracks(), ...(shared?.getTracks() ?? [])]) track.stop(); };
  let context;
  try {
    context = new AudioContext();
    return await capture({ context, microphone, shared, release, onSound, onLost, onCallLost, onPart });
  } catch (error) {
    release();
    void context?.close().catch(() => {});
    throw error;
  }
}

async function capture({ context, microphone, shared, release, onSound, onLost, onCallLost, onPart }) {
  let source = context.createMediaStreamSource(microphone);
  let stream = microphone;
  if (shared) {
    const both = new GainNode(context, { channelCount: 1, channelCountMode: 'explicit' });
    source.connect(both);
    context.createMediaStreamSource(new MediaStream(shared.getAudioTracks())).connect(both);
    const mixed = context.createMediaStreamDestination();
    both.connect(mixed);
    source = both;
    stream = mixed.stream;
    // A context that sleeps would record silence.
    await Promise.race([context.resume(), new Promise((_, reject) => { setTimeout(() => reject(new Error('The sound did not start')), 5000); })]);
  }
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  const media = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 48_000 });
  const chunks = [];
  media.ondataavailable = (event) => {
    if (!event.data.size) return;
    chunks.push(event.data);
    onPart(event.data);
  };
  const finished = new Promise((resolve) => { media.onstop = resolve; });

  const analyser = context.createAnalyser();
  source.connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);
  // Live words are an extra, so a browser without worklets still records.
  if (onSound && context.audioWorklet) {
    void context.audioWorklet.addModule('/app-sound.js').then(() => {
      if (context.state === 'closed') return;
      const sound = new AudioWorkletNode(context, 'sevawell-sound', { numberOfOutputs: 0 });
      sound.port.onmessage = ({ data }) => { if (media.state === 'recording') onSound(data); };
      source.connect(sound);
    }).catch(() => {});
  }
  void context.resume();

  // A phone that locks its screen stops the recording, so ask it to stay awake.
  let awake = null;
  const stayAwake = () => {
    if (document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    navigator.wakeLock.request('screen').then((lock) => {
      if (media.state === 'inactive') void lock.release();
      else awake = lock;
    }, () => {});
  };
  document.addEventListener('visibilitychange', stayAwake);
  stayAwake();

  let stopping = false;
  microphone.getAudioTracks()[0].addEventListener('ended', () => { if (!stopping) onLost(); });
  shared?.getAudioTracks()[0].addEventListener('ended', () => { if (!stopping) onCallLost(); });
  media.start(1000);
  if (shared?.getAudioTracks()[0].readyState === 'ended') onCallLost(); // Sharing stopped while the microphone was asked for.

  let before = 0;
  let since = performance.now();
  const seconds = () => (before + (since === null ? 0 : performance.now() - since)) / 1000;
  return {
    seconds,
    get paused() { return since === null; },
    /** How loud it is right now, from 0 to 1. */
    level() {
      if (since === null) return 0;
      analyser.getByteTimeDomainData(samples);
      return samples.reduce((most, v) => Math.max(most, Math.abs(v - 128)), 0) / 128;
    },
    pause() {
      if (since === null || media.state !== 'recording') return;
      before = seconds() * 1000;
      since = null;
      media.pause();
    },
    resume() {
      if (since !== null || media.state !== 'paused') return;
      since = performance.now();
      media.resume();
    },
    async stop() {
      stopping = true;
      before = seconds() * 1000;
      since = null;
      if (media.state !== 'inactive') {
        media.stop();
        await finished;
      }
      document.removeEventListener('visibilitychange', stayAwake);
      void awake?.release();
      void context.close();
      release();
      return new Blob(chunks, { type: media.mimeType });
    },
  };
}
