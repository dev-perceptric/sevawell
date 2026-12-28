/** Plays the first sample session through the app's own screens, on the home page. */
import { Pause, Play } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import samples from '../../server/samples.json';
import { Button } from '@/components/ui/button';
import { AiStatus, Busy, FORMATS, halves, Heard, LiveRecording, Paper, Shell, Sidebar } from './views';

const maya = samples[0];
const people = Object.fromEntries(Object.entries(maya.speakers)) as Record<string, string>;
const texts = maya.notes as Record<string, string>;
const NOTICE = 'AI draft. A clinician must check it against the session before it is signed or shared.';

/** Each scene is a function of its own clock, so it can be paused, replayed and skipped to. */
const SCENES = [
  { name: 'Record', ms: 6000, says: 'The session is recorded in the browser.' },
  { name: 'Transcript', ms: 7500, says: 'Each speaker is separated and named.' },
  { name: 'Note', ms: 8500, says: 'The SOAP note is drafted from the transcript.' },
  { name: 'Review', ms: 6000, says: 'You check the draft and copy it into the record.' },
  { name: 'Handout', ms: 7500, says: 'The same session becomes a home programme.' },
] as const;
const TICK = 80;

const upTo = (text: string, share: number) => {
  const words = text.split(/(?<=\s)/);
  return words.slice(0, Math.floor(words.length * Math.min(1, Math.max(0, share)))).join('');
};
/** A steady, speech-like level for a moment in time. */
const loud = (n: number) => Math.max(.02, (Math.sin(n * .9) * .5 + .5) * (Math.sin(n * .23) * .5 + .5) * (Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1) * .62);

export function Showcase() {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [{ scene, ms }, setAt] = useState({ scene: still ? 2 : 0, ms: still ? 1e6 : 0 });
  const [playing, setPlaying] = useState(!still);
  const [seen, setSeen] = useState(false);
  const [cursor, setCursor] = useState({ x: 60, y: 82 });
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: .3 });
    watch.observe(frame.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || !seen) return;
    const timer = setInterval(() => setAt((at) => at.ms + TICK < SCENES[at.scene].ms
      ? { ...at, ms: at.ms + TICK } : { scene: (at.scene + 1) % SCENES.length, ms: 0 }), TICK);
    return () => clearInterval(timer);
  }, [playing, seen]);

  const heard = scene === 1 ? Math.min(maya.turns.length, 2 + Math.floor(ms / 420)) : maya.turns.length;
  const handout = scene === 4 && ms > 1000;
  const format = handout ? 'home-practice' : 'slp-session-note';
  const share = scene === 2 ? (ms - 700) / 6600 : scene === 4 ? (ms - 1500) / 4600 : 1;
  const writing = (scene === 2 || handout) && share < 1;
  const checked = scene === 3 ? ms > 2000 : scene === 4 && !handout;
  const copied = scene === 3 && ms > 4000;

  // Where the pointer is heading, and whether it is pressing.
  const [aim, press] = scene === 0 ? [ms > 2800 && 'finish', 4400]
    : scene === 1 ? [ms > 5000 && 'write', 6900]
    : scene === 3 ? (ms < 2700 ? ['check', 1900] : ['copy', 3900])
    : scene === 4 ? [ms < 1900 && 'home-practice', 950] : [false, 0];
  const pressing = !!aim && ms >= press && ms < press + 260;
  const pane = scene >= 2 ? 'note' : 'heard';

  useLayoutEffect(() => {
    const box = frame.current!;
    if (aim === 'home-practice') { const tabs = box.querySelector('[data-part=tabs]')!; tabs.scrollLeft = tabs.scrollWidth; }
    const target = aim && box.querySelector(`[data-act="${aim}"]`);
    if (!target) return;
    const a = box.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    setCursor({ x: ((b.left + Math.min(b.width * .6, 90) - a.left) / a.width) * 100, y: ((b.top + b.height * .6 - a.top) / a.height) * 100 });
  }, [aim]);
  useLayoutEffect(() => {
    const follow = (name: string) => { const el = frame.current!.querySelector(name); if (el) el.scrollTop = el.scrollHeight; };
    if (scene === 1) follow('[data-part=heard]');
    if (writing) follow('[data-part=sheet]');
  }, [scene, heard, writing, ms]);

  return (
    <div className="showcase">
      <div className="window" ref={frame}>
        <Shell className="framed" data-pane={pane} inert side={
          <Sidebar own={[]} samples={samples} active={scene === 0 ? undefined : maya.id} recording={scene === 0 && ms < 4600} status={<AiStatus>Live AI is on</AiStatus>} />
        } main={
          <div className="h-full overflow-hidden">
            {scene === 0 ? <div className="grid h-full place-items-center p-6">{ms < 4600
              ? <div className="w-[min(720px,100%)]"><LiveRecording seconds={1382 + ms / 1000} level={Array.from({ length: 64 }, (_, i) => loud(i + Math.floor(ms / TICK)))} /></div>
              : <Busy>Transcribing the session</Busy>}</div>
            : <div data-part="halves" className={halves}>
                <Heard title={maya.title} about={maya.about} sample editable={false} turns={maya.turns.slice(0, heard)} names={people} />
                <Paper formats={Object.keys(FORMATS)} format={format} notice={NOTICE} copied={copied ? 'Copied' : ''}
                  draft={writing ? upTo(texts[format], share) : undefined}
                  note={scene === 1 || writing ? undefined : { text: texts[format], from: '', checked }}
                  empty={<><p>Check the transcript, then write the session note.</p><Button size="lg" data-act="write">Write the note</Button></>} />
              </div>}
          </div>
        } />
        <svg className={pressing ? 'cursor press' : 'cursor'} data-on={!!aim && playing} style={{ left: `${cursor.x}%`, top: `${cursor.y}%` }} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l14 8-6.2 1.8L9.6 19z" /></svg>
      </div>
      <div className="scenes">
        <div role="group" aria-label="Product tour">
          {SCENES.map((s, i) => <button key={s.name} aria-pressed={i === scene} onClick={() => setAt({ scene: i, ms: still || !playing ? s.ms - TICK : 0 })}>
            {s.name}<i style={{ scale: `${i === scene ? Math.min(1, ms / s.ms) : 0} 1` }} /></button>)}
        </div>
        <button className="hold" aria-label={playing ? 'Pause the tour' : 'Play the tour'} onClick={() => { setPlaying(!playing); if (ms > SCENES[scene].ms) setAt({ scene, ms: 0 }); }}>
          {playing ? <Pause size={17} fill="currentColor" aria-hidden="true" /> : <Play size={17} fill="currentColor" aria-hidden="true" />}</button>
      </div>
      <p className="says">{SCENES[scene].says} <span>Fictional session with an example note.</span></p>
    </div>
  );
}
