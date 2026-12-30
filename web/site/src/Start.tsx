import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from 'cn';
import { ApiError, transcribe, unlock, type Status, type Turn } from './api';
import type { Session } from './main';
import { Recorder } from './Recorder';
import { figure } from './figures/index.js';
import { Busy, Problem, Tell } from './views';

/** Scenes with no faces: the people in them are models, not Maya or Robert. */
const PHOTOS: Record<string, string> = { 'daniel-blood-pressure': '/photos/talk-900.webp', 'maya-r-sounds': '/photos/toys-900.webp' };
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

  const alone = recording || !!audio;
  return (
    // Nothing else to look at while a session is being recorded.
    <div className={cn('mx-auto grid w-[min(1240px,100%-clamp(32px,6cqi,88px))] grid-cols-1 items-start justify-center gap-[clamp(28px,3cqi,52px)] py-[clamp(32px,4cqi,56px)]',
      alone ? 'grid-cols-[minmax(0,720px)]' : 'wide:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]')}>
      <section hidden={alone}>
        <h1 className="text-[clamp(2.2rem,3.4vw,3rem)]">Start a session</h1>
        <p className="mt-2.5 mb-7 text-lg text-muted-foreground">Open a fictional session and see the clinical note it becomes.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {status.samples.map((s) => (
            <button key={s.id} data-act="sample" onClick={() => onSample(s.id)} className="group flex flex-col overflow-clip rounded-2xl bg-muted pb-6 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
              <span className="mb-5.5 overflow-clip"><img src={PHOTOS[s.id] ?? '/photos/chart.webp'} alt="" width="900" height="600" className="aspect-[1.5] w-full object-cover transition-transform duration-500 group-hover:scale-103" /></span>
              <strong className="px-5.5 font-display text-[1.45rem]/tight font-medium tracking-[-.02em]">{s.title}</strong><span className="mt-0.5 px-5.5 text-muted-foreground">{s.about}</span>
              <q className="mt-4 mb-5 px-5.5 font-display">{s.quote}</q>
              <Button asChild className="mx-5.5 mt-auto self-start group-hover:bg-primary/90"><span>Open this session</span></Button>
            </button>
          ))}
        </div>
      </section>

      <Card>
        <CardHeader><h2 className="text-[1.7rem]">Your own session</h2></CardHeader>
        <CardContent className="grid gap-4.5">
          {!anyLive && <Tell>Recording and pasting will work once the AI accounts are connected to this server. The sample sessions work now.</Tell>}
          {!anyLive && <Drawing />}
          {anyLive && !status.unlocked && <Unlock onUnlocked={onUnlocked} />}
          {anyLive && status.unlocked && <>
            <Label className="items-start gap-3 text-base leading-snug font-normal"><Checkbox checked={madeUp} disabled={recording || working} onCheckedChange={(on) => setMadeUp(on === true)} />
              This session is fictional. It contains no real patient information.</Label>

            {!status.speech && <Tell>Recording is not connected yet. You can paste a transcript.</Tell>}
            {status.speech && (audio ? (
              <div data-part="ready" className="grid gap-3">
                <audio controls className="w-full" src={audio.url} aria-label="Your recording" />
                {working
                  ? <Busy>Transcribing. This can take a few minutes for a long session.</Busy>
                  : <div className="flex flex-wrap gap-2.5">
                      <Button disabled={!madeUp} onClick={run}>{error ? 'Try again' : 'Transcribe'}</Button>
                      <Button variant="outline" onClick={() => { setAudio(undefined); setError(''); }}>Delete recording</Button>
                    </div>}
              </div>
            ) : <>
              <Recorder disabled={!madeUp} onDone={take} onActive={setRecording} />
              {!recording && <Button asChild variant="outline"><label className={cn('relative cursor-pointer has-focus-visible:ring-[3px] has-focus-visible:ring-ring', !madeUp && 'cursor-not-allowed opacity-50')}>
                <input type="file" className="absolute inset-0 cursor-[inherit] opacity-0" accept="audio/*,video/mp4,video/webm,.m4a" disabled={!madeUp} onChange={(e) => { if (e.target.files?.[0]) take(e.target.files[0]); e.target.value = ''; }} />
                Upload a recording</label></Button>}
            </>)}
            {error && <Problem>{error}</Problem>}

            {status.notes && !alone && (
              <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); onOpen(readPasted(pasted)); }}>
                <Label htmlFor="pasted">Or paste a transcript</Label>
                <Textarea id="pasted" value={pasted} className="max-h-80 min-h-32" onChange={(e) => setPasted(e.target.value)} placeholder={'Clinician: How was practice this week?\nMum: We managed four nights.'} />
                <Button variant="outline" disabled={!madeUp || !pasted.trim()}>Use this transcript</Button>
              </form>)}
          </>}
        </CardContent>
      </Card>
    </div>
  );
}

/** Our stethoscope, listening. */
function Drawing() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => figure(box.current!, 'stethoscope'), []);
  return <div ref={box} className="mx-auto w-[min(100%,340px)] [--hairline-edge:#3f6257] [--hairline-hi:#10261f] [--hairline-lo:#cfd8d1] [--hairline-mid:#8ba398] [--hairline-plate:#fff] [--hairline-stroke:1.1]" />;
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
    <form className="grid gap-3" onSubmit={submit}>
      <Label htmlFor="passcode" className="leading-snug">Enter the demo passcode to record or paste a session.</Label>
      <div className="flex gap-2.5"><Input id="passcode" type="password" autoComplete="current-password" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
        <Button size="lg" disabled={!passcode || busy}>Unlock</Button></div>
      {error && <Problem>{error}</Problem>}
    </form>
  );
}
