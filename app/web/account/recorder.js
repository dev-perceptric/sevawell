/** One recording from this device's microphone. The sound stays in memory until it is sent. */

const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

export function microphoneProblem(error) {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'The microphone is blocked. Allow it for this site in your browser settings, then try again.';
  if (name === 'NotFoundError') return 'No microphone was found. Plug one in, or import a recording.';
  return 'The microphone couldn’t be started. Close other apps that use it, then try again.';
}

export async function record({ onSound, onLost }) {
  if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('unsupported');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } });
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  const media = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 48_000 });
  const chunks = [];
  media.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  const finished = new Promise((resolve) => { media.onstop = resolve; });

  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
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
  stream.getAudioTracks()[0].addEventListener('ended', () => { if (!stopping) onLost(); });
  media.start(1000);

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
      stream.getTracks().forEach((track) => track.stop());
      return new Blob(chunks, { type: media.mimeType });
    },
  };
}
