import { useEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';
import { LiveRecording } from './views';

const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

const problem = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'The microphone is blocked. Allow it for this site in your browser settings, then try again.';
  if (name === 'NotFoundError') return 'No microphone was found. Plug one in, or upload a recording.';
  return 'The microphone could not be started. Close other apps that use it, then try again.';
};

type Props = { disabled: boolean; onDone: (audio: Blob) => void; onActive: (active: boolean) => void };

export function Recorder({ disabled, onDone, onActive }: Props) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'paused'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState<number[]>(() => Array(44).fill(0));
  const [error, setError] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const cleanup = useRef<() => void>(() => {});
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; cleanup.current(); };
  }, []);

  useEffect(() => {
    if (state !== 'recording') return;
    const started = performance.now() - seconds * 1000;
    const timer = setInterval(() => setSeconds((performance.now() - started) / 1000), 250);
    return () => clearInterval(timer);
    // The timer restarts from the time already recorded when recording resumes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  async function start() {
    setError('');
    setState('starting');
    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('unsupported');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } });
    } catch (reason) {
      setError(problem(reason));
      setState('idle');
      return;
    }
    if (gone.current) { stream.getTracks().forEach((track) => track.stop()); return; }
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const media = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 48_000 });
    const chunks: Blob[] = [];
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const meter = setInterval(() => {
      if (media.state !== 'recording') return;
      analyser.getByteTimeDomainData(samples);
      const peak = samples.reduce((most, v) => Math.max(most, Math.abs(v - 128)), 0) / 128;
      setLevel((old) => [...old.slice(1), peak]);
    }, 90);
    let kept = true;
    cleanup.current = () => {
      kept = false;
      if (media.state !== 'inactive') media.stop();
    };
    media.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    // Also runs when the microphone is unplugged, so what was recorded is kept.
    media.onstop = () => {
      clearInterval(meter);
      void context.close();
      stream.getTracks().forEach((track) => track.stop());
      onActive(false);
      if (kept) onDone(new Blob(chunks, { type: media.mimeType }));
    };
    recorder.current = media;
    media.start(1000);
    setState('recording');
    onActive(true);
  }

  if (state === 'recording' || state === 'paused') {
    const paused = state === 'paused';
    return <LiveRecording paused={paused} seconds={seconds} level={level} onFinish={() => recorder.current?.stop()} onPause={() => {
      if (paused) recorder.current?.resume(); else recorder.current?.pause();
      setState(paused ? 'recording' : 'paused');
    }} />;
  }
  return (
    <div className="recorder">
      <button className="mic" disabled={disabled || state === 'starting'} onClick={start}>
        <Mic size={34} strokeWidth={1.8} aria-hidden="true" />
        <span>{state === 'starting' ? 'Waiting for the microphone' : 'Record a session'}</span>
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
