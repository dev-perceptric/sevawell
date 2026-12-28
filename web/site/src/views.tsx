/**
 * The app's screens, without any state of their own. The app fills them with a real
 * session. The home page plays the same screens, so what visitors see is the product.
 */
import { ClipboardCheck, Copy, FileText, House, ListChecks, Pencil, Play, Plus, RefreshCw, Stethoscope, Trash2, TrendingUp, Pause, Square } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Turn } from './api';
import { NoteView, settled } from './note';

export type Note = { text: string; from: string; checked: boolean; example?: boolean };
export type Entry = { id: string; title: string; about: string };

export const FORMATS: Record<string, { name: string; icon: typeof FileText }> = {
  'slp-session-note': { name: 'Session note', icon: FileText },
  'slp-evaluation': { name: 'Evaluation', icon: ListChecks },
  'slp-progress-report': { name: 'Progress report', icon: TrendingUp },
  'soap-note': { name: 'Clinical visit', icon: Stethoscope },
  'home-practice': { name: 'Home practice', icon: House },
};
export const formatName = (id: string) => FORMATS[id]?.name ?? 'Note';
const ROLES = ['Clinician', 'Patient', 'Parent or carer', 'Partner', 'Teacher', 'Other'];

const initials = (name: string) =>
  (/^Speaker (.)$/.exec(name)?.[1] ?? name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')).toUpperCase();

function Face({ name, tone }: { name: string; tone: number }) {
  return <i className="face" data-tone={tone % 4} aria-hidden="true">{initials(name)}</i>;
}

export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

type SidebarProps = {
  own: Entry[]; samples: Entry[]; active?: string; recording?: boolean; status?: ReactNode;
  onNew?: () => void; onOpen?: (id: string) => void;
};

export function Sidebar({ own, samples, active, recording, status, onNew, onOpen }: SidebarProps) {
  const list = (entries: Entry[]) => <ul>{entries.map((s) => <li key={s.id}>
    <button aria-current={s.id === active || undefined} onClick={() => onOpen?.(s.id)}><strong>{s.title}</strong><span>{s.about}</span></button></li>)}</ul>;
  return (
    <header className="side">
      <a className="brand" href="/"><img src="/icon.svg" alt="" />Sevawell</a>
      <button className="btn new" aria-current={!active || undefined} onClick={onNew}>
        {recording ? <><i className="dot" />Recording</> : <><Plus size={18} aria-hidden="true" />New session</>}</button>
      <nav aria-label="Sessions">
        {own.length > 0 && <><h2>Your sessions</h2>{list(own)}</>}
        <h2>Sample sessions</h2>{list(samples)}
      </nav>
      <p className="foot">{status}</p>
    </header>
  );
}

type LiveProps = { paused?: boolean; seconds: number; level: number[]; onFinish?: () => void; onPause?: () => void };

export function LiveRecording({ paused = false, seconds, level, onFinish, onPause }: LiveProps) {
  return (
    <div className="recorder live">
      <p role="status"><i className="dot" />{paused ? 'Paused' : 'Recording'}</p>
      <p className="time">{clock(seconds)}</p>
      <div className="meter" aria-hidden="true">
        {level.map((v, i) => <i key={i} style={{ height: `${Math.max(5, Math.min(100, v * 190))}%` }} />)}
      </div>
      <div className="row">
        <button className="btn" data-act="finish" onClick={onFinish}><Square size={15} fill="currentColor" aria-hidden="true" />Finish recording</button>
        <button className="btn quiet" onClick={onPause}>{paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}{paused ? 'Resume' : 'Pause'}</button>
      </div>
    </div>
  );
}

type HeardProps = {
  title: string; about: string; sample: boolean; editable: boolean;
  turns: Turn[]; names: Record<string, string>; ownNotes?: string;
  onTurn?: (index: number, text: string) => void; onName?: (speaker: string, name: string) => void;
  onOwnNotes?: (text: string) => void; onDelete?: () => void;
};

/** The left half: who spoke and what was said. */
export function Heard({ title, about, sample, editable, turns, names, ownNotes = '', onTurn, onName, onOwnNotes, onDelete }: HeardProps) {
  const speakers = [...new Set(turns.map((t) => t.speaker))].filter(Boolean);
  const nameOf = (s: string) => names[s] || `Speaker ${s}`;
  return (
    <section className="heard" aria-label="Transcript">
      <div className="title">
        <h1>{title}</h1><p>{about}</p>
        <div className="chips">{sample && <span>Fictional session</span>}
          {onDelete && <button className="chip" onClick={onDelete}><Trash2 size={15} aria-hidden="true" />Delete session</button>}</div>
      </div>
      <a className="jump" href="#note">Go to the note</a>
      {!sample && speakers.length > 0 && <fieldset className="who"><legend>Who is speaking?</legend>
        {speakers.map((s, i) => <label key={s}><Face name={nameOf(s)} tone={i} /><span>{/^[A-Z]$/.test(s) ? `Speaker ${s}` : s}</span>
          <input list="roles" value={names[s] ?? ''} placeholder="Name or role" onChange={(e) => onName?.(s, e.target.value)} /></label>)}
        <datalist id="roles">{ROLES.map((r) => <option key={r} value={r} />)}</datalist></fieldset>}
      <div className="turns">
        {turns.map((t, i) => <label key={i} className={t.speaker ? 'turn' : 'turn plain'}>
          {t.speaker ? <><Face name={nameOf(t.speaker)} tone={speakers.indexOf(t.speaker)} /><b>{nameOf(t.speaker)}</b></> : <b className="hide">Transcript</b>}
          <span className="grow" data-text={t.text}>
            <textarea rows={1} value={t.text} readOnly={!editable} onChange={(e) => onTurn?.(i, e.target.value)} />
          </span></label>)}
      </div>
      {editable && <label className="mine">Your own notes, if you made any
        <textarea rows={3} value={ownNotes} placeholder="Scores, observations, anything not said aloud" onChange={(e) => onOwnNotes?.(e.target.value)} /></label>}
    </section>
  );
}

type PaperProps = {
  formats: string[]; format: string; notice: string; note?: Note; stale?: boolean;
  /** The text so far, while a note is being written. */
  draft?: string; error?: string; example?: ReactNode; empty: ReactNode; editing?: boolean; copied?: string; canWrite?: boolean; busy?: boolean;
  onFormat?: (id: string) => void; onStop?: () => void; onText?: (text: string) => void; onChecked?: (checked: boolean) => void;
  onCopy?: () => void; onEditing?: () => void; onWrite?: () => void;
};

/** The right half: the note, and what the clinician does with it. */
export function Paper(p: PaperProps) {
  const { note } = p;
  const writing = p.draft !== undefined;
  const tabs = useRef<HTMLDivElement>(null);
  // Brings the chosen format into view without moving the page.
  useEffect(() => {
    const row = tabs.current!;
    const tab = row.querySelector<HTMLElement>('[aria-pressed=true]');
    if (tab) row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  }, [p.format]);
  return (
    <section className="paper" id="note" aria-label="Note">
      <div className="tabs" ref={tabs} role="group" aria-label="Note format">
        {p.formats.map((id) => { const Icon = FORMATS[id]?.icon ?? FileText; return (
          <button key={id} data-act={id} aria-pressed={id === p.format} onClick={() => p.onFormat?.(id)}><Icon size={16} aria-hidden="true" />{formatName(id)}</button>); })}
      </div>
      <div className="sheet">
        {writing ? <>
          <p className="busy" role="status">{p.draft ? 'Writing the note' : 'Reading the session'}</p>
          <div className="body"><NoteView markdown={settled(p.draft!)} /></div>
          <button className="btn quiet stop" onClick={p.onStop}>Stop</button>
        </> : <>
          {p.error && <p className="error" role="alert">{p.error}</p>}
          {note ? <>
            {note.example && <p className="tell">{p.example}</p>}
            {p.stale && <p className="tell">The transcript has changed since this was written.</p>}
            {(note.checked || !note.example) && <p className={note.checked ? 'pill ok' : 'pill'}>{note.checked ? 'Checked by you' : p.notice}</p>}
            {p.editing
              ? <textarea className="edit" aria-label="Edit the note" autoFocus value={note.text} onChange={(e) => p.onText?.(e.target.value)} />
              : <div className="body"><NoteView markdown={note.text} /></div>}
          </> : <div className="empty">{p.empty}</div>}
        </>}
      </div>
      {note && !writing && <div className="actions">
        <label className="check" data-act="check"><input type="checkbox" checked={note.checked} onChange={(e) => p.onChecked?.(e.target.checked)} /><span>I have checked this against the session</span></label>
        <div className="row">
          <button className="btn" data-act="copy" onClick={p.onCopy}><Copy size={17} aria-hidden="true" />Copy note</button>
          <button className="btn quiet" onClick={p.onEditing}><Pencil size={16} aria-hidden="true" />{p.editing ? 'Done editing' : 'Edit'}</button>
          {p.canWrite && <button className="btn quiet" disabled={p.busy} onClick={p.onWrite}><RefreshCw size={16} aria-hidden="true" />Write again</button>}
          <p role="status" className="copied">{p.copied && <><ClipboardCheck size={17} aria-hidden="true" />{p.copied}</>}</p>
        </div>
      </div>}
    </section>
  );
}

