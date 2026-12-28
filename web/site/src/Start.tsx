import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, transcribe, unlock, type Status, type Turn } from './api';
import type { Session } from './main';
import { Recorder } from './Recorder';
import { figure } from './figures/index.js';

/** Scenes with no faces: the people in them are models, not Maya or Robert. */
const PHOTOS: Record<string, string> = { 'maya-r-sounds': '/photos/toys-900.webp' };
const MAX_BYTES = 200 * 1024 * 1024;

/** "Name: words" starts a new turn; any other line continues the last one. */
export function readPasted(text: string): Pick<Session, 'turns' | 'speakers'> {
  const names: string[] = [];
  const turns: Turn[] = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const match = /^([\p{L}][\p{L}\p{N} .'’-]{0,30}):\s+(.+)$/u.exec(line);
    if (match) {
      if (!names.includes(match[1])) names.push(match[1]);
      turns.push({ speaker: match[1], text: match[2] });
    } else if (turns.length) turns[turns.length - 1].text += `\n${line}`;
    else turns.push({ speaker: '', text: line });
  }
  return { turns, speakers: Object.fromEntries(names.map((n) => [n, n])) };
}

type Props = {
  status: Status; onUnlocked: () => Promise<void>; onSample: (id: string) => void;
  onOpen: (heard: Pick<Session, 'turns' | 'speakers'>) => void; onBusy: (busy: boolean) => void; onRecording: (recording: boolean) => void;
};

export function Start({ status, onUnlocked, onSample, onOpen, onBusy, onRecording }: Props) {
  const [madeUp, setMadeUp] = useState(false);
  const [pasted, setPasted] = useState('');
  const [audio, setAudio] = useState<{ blob: Blob; url: string }>();
  const [working, setWorking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const anyLive = status.notes || status.speech;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio.url); }, [audio]);
  useEffect(() => onBusy(recording || !!audio || !!pasted), [recording, audio, pasted, onBusy]);
  useEffect(() => onRecording(recording), [recording, onRecording]);

  function take(blob: Blob) {
    setError('');
    if (!blob.size) setError('That recording is empty. Try again.');
    else if (blob.size > MAX_BYTES) setError('That file is larger than 200 MB. Use a shorter or compressed recording.');
    else setAudio({ blob, url: URL.createObjectURL(blob) });
  }

  async function run() {
    const controller = new AbortController();
    request.current = controller;
    setWorking(true);
    setError('');
    try {
      const turns = await transcribe(audio!.blob, controller.signal);
      onOpen({ turns, speakers: {} });
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError((reason as Error).message);
      setWorking(false);
      if (reason instanceof ApiError && reason.status === 401) void onUnlocked();
    }
  }

  return (
    <div className={recording || audio ? 'start focus' : 'start'}>
      <section className="samples">
        <h1>Start a session</h1>
        <p className="lead">Open a fictional session and see the clinical note it becomes.</p>
        <div className="cards">
          {status.samples.map((s) => (
            <button key={s.id} disabled={recording || working} onClick={() => onSample(s.id)}>
              <img src={PHOTOS[s.id] ?? '/photos/chart.webp'} alt="" width="900" height="600" />
              <strong>{s.title}</strong><span>{s.about}</span>
              <q>{s.quote}</q>
              <em>Open this session</em>
            </button>
          ))}
        </div>
      </section>

      <section className="own">
        <h2>Your own session</h2>
        {!anyLive && <p className="tell">Recording and pasting will work once the AI accounts are connected to this server. The two sample sessions work now.</p>}
        {!anyLive && <Drawing />}
        {anyLive && !status.unlocked && <Unlock onUnlocked={onUnlocked} />}
        {anyLive && status.unlocked && <>
          <label className="check"><input type="checkbox" checked={madeUp} disabled={recording || working} onChange={(e) => setMadeUp(e.target.checked)} />
            <span>This session is fictional. It contains no real patient information.</span></label>

          {!status.speech && <p className="tell">Recording is not connected yet. You can paste a transcript.</p>}
          {status.speech && (audio ? (
            <div className="ready">
              <audio controls src={audio.url} aria-label="Your recording" />
              {working
                ? <p role="status" className="busy">Transcribing. This can take a few minutes for a long session.</p>
                : <div className="row">
                    <button className="btn" disabled={!madeUp} onClick={run}>{error ? 'Try again' : 'Transcribe'}</button>
                    <button className="btn quiet" onClick={() => { setAudio(undefined); setError(''); }}>Delete recording</button>
                  </div>}
            </div>
          ) : <>
            <Recorder disabled={!madeUp} onDone={take} onActive={setRecording} />
            {!recording && <label className={madeUp ? 'file' : 'file off'}>
              <input type="file" accept="audio/*,video/mp4,video/webm,.m4a" disabled={!madeUp} onChange={(e) => { if (e.target.files?.[0]) take(e.target.files[0]); e.target.value = ''; }} />
              Upload a recording</label>}
          </>)}
          {error && <p className="error" role="alert">{error}</p>}

          {status.notes && !audio && !recording && (
            <form className="paste" onSubmit={(e) => { e.preventDefault(); onOpen(readPasted(pasted)); }}>
              <label htmlFor="pasted">Or paste a transcript</label>
              <textarea id="pasted" rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={'Clinician: How was practice this week?\nMum: We managed four nights.'} />
              <button className="btn quiet" disabled={!madeUp || !pasted.trim()}>Use this transcript</button>
            </form>)}
        </>}
      </section>
    </div>
  );
}

/** Our stethoscope, listening. */
function Drawing() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => figure(box.current!, 'stethoscope'), []);
  return <div className="drawing" ref={box} />;
}

function Unlock({ onUnlocked }: { onUnlocked: () => Promise<void> }) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try { await unlock(passcode); await onUnlocked(); } catch (reason) { setError((reason as Error).message); }
    setBusy(false);
  }
  return (
    <form className="unlock" onSubmit={submit}>
      <label htmlFor="passcode">Enter the demo passcode to record or paste a session.</label>
      <div className="row"><input id="passcode" type="password" autoComplete="current-password" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
        <button className="btn" disabled={!passcode || busy}>Unlock</button></div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
