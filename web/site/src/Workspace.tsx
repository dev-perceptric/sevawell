import { useEffect, useRef, useState } from 'react';
import { ApiError, writeNote, type Status } from './api';
import type { Session } from './main';
import { NoteView, plain } from './note';

const SHORT: Record<string, string> = {
  'slp-session-note': 'Session note', 'slp-evaluation': 'Evaluation', 'slp-progress-report': 'Progress report',
  'soap-note': 'Clinical visit', 'home-practice': 'Home practice',
};
const ROLES = ['Clinician', 'Client', 'Parent or carer', 'Partner', 'Teacher', 'Other'];
type Note = { text: string; from: string; checked: boolean; example?: boolean };

export function Workspace({ session, status, onLocked }: { session: Session; status: Status; onLocked: () => void }) {
  const [turns, setTurns] = useState(session.turns);
  const [names, setNames] = useState(session.speakers);
  const [ownNotes, setOwnNotes] = useState('');
  const [format, setFormat] = useState(status.templates[0].id);
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [draft, setDraft] = useState<{ format: string; text: string }>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState('');
  const request = useRef<AbortController | null>(null);

  const live = status.notes && status.unlocked;
  const speakers = [...new Set(turns.map((t) => t.speaker))].filter(Boolean);
  const nameOf = (s: string) => names[s] || `Speaker ${s}`;
  const transcript = turns.filter((t) => t.text.trim())
    .map((t) => (t.speaker ? `${nameOf(t.speaker)}: ${t.text.trim()}` : t.text.trim())).join('\n');
  const source = `${transcript}\n\n${ownNotes.trim()}`;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { setEditing(false); setCopied(''); }, [format]);

  const example = !live ? session.examples?.[format] : undefined;
  const note = notes[format] ?? (example ? { text: example, from: source, checked: false, example: true } : undefined);
  const writing = draft?.format === format;
  const update = (change: Partial<Note>) => { if (note) setNotes((n) => ({ ...n, [format]: { ...note, ...change } })); setCopied(''); };

  async function write() {
    if (note && !note.example && !confirm('Write this note again? Your changes to it will be replaced.')) return;
    const controller = new AbortController();
    request.current = controller;
    setErrors((e) => ({ ...e, [format]: '' }));
    setEditing(false);
    setDraft({ format, text: '' });
    try {
      const text = await writeNote(format, transcript, ownNotes, controller.signal,
        (more) => setDraft((d) => d && { ...d, text: d.text + more }));
      setNotes((n) => ({ ...n, [format]: { text, from: source, checked: false } }));
    } catch (reason) {
      if (!controller.signal.aborted) setErrors((e) => ({ ...e, [format]: (reason as Error).message }));
      if (reason instanceof ApiError && reason.status === 401) onLocked();
    }
    if (request.current === controller) setDraft(undefined);
  }

  async function copy() {
    const text = plain(note!.text) + (note!.checked ? '' : `\n\n${note!.example ? 'Example note from a made-up session.' : status.notice}`);
    try { await navigator.clipboard.writeText(text); setCopied('Copied'); } catch { setCopied('Copying was blocked. Select the note and copy it.'); }
  }

  return (
    <div className="work">
      <section className="heard" aria-labelledby="heard">
        <h1 id="heard">{session.title}</h1>
        <a className="jump" href="#note">Go to the note</a>
        {!session.examples && speakers.length > 0 && <fieldset className="who"><legend>Who is speaking?</legend>
          {speakers.map((s) => <label key={s}><span>{/^[A-Z]$/.test(s) ? `Speaker ${s}` : s}</span>
            <input list="roles" value={names[s] ?? ''} placeholder="Name or role" onChange={(e) => setNames((n) => ({ ...n, [s]: e.target.value }))} /></label>)}
          <datalist id="roles">{ROLES.map((r) => <option key={r} value={r} />)}</datalist></fieldset>}
        <div className="turns">
          {turns.map((t, i) => <label key={i} className={t.speaker === speakers[0] ? 'turn first' : 'turn'}>
            {t.speaker ? <b>{nameOf(t.speaker)}</b> : <b className="hide">Transcript</b>}
            <span className="grow" data-text={t.text}>
              <textarea rows={1} value={t.text} readOnly={!live} onChange={(e) => setTurns((all) => all.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)))} />
            </span></label>)}
        </div>
        {live && <label className="mine">Your own notes, if you made any
          <textarea rows={3} value={ownNotes} placeholder="Scores, observations, anything not said aloud" onChange={(e) => setOwnNotes(e.target.value)} /></label>}
      </section>

      <section className="paper" id="note" aria-label="Note">
        <div className="tabs" role="group" aria-label="Note format">
          {status.templates.map((t) => <button key={t.id} aria-pressed={t.id === format} onClick={() => setFormat(t.id)}>{SHORT[t.id] ?? t.name}</button>)}
        </div>
        <div className="sheet">
          {writing ? <>
            <p className="busy" role="status">{draft.text ? 'Writing the note' : 'Reading the session'}</p>
            <NoteView markdown={draft.text} />
            <button className="btn quiet stop" onClick={() => { request.current?.abort(); setDraft(undefined); }}>Stop</button>
          </> : <>
            {errors[format] && <p className="error" role="alert">{errors[format]}</p>}
            {note ? <>
              {note.example && <p className="tell">We wrote this example in advance. Live AI is {status.notes ? 'locked. Go back and enter the passcode to use it.' : 'not connected yet.'}</p>}
              {!note.example && note.from !== source && <p className="tell">The transcript has changed since this was written.</p>}
              {(note.checked || !note.example) && <p className={note.checked ? 'draft ok' : 'draft'}>{note.checked ? 'Checked by you' : status.notice}</p>}
              {editing
                ? <textarea className="edit" aria-label="Edit the note" autoFocus value={note.text} onChange={(e) => update({ text: e.target.value, checked: false })} />
                : <div className="body"><NoteView markdown={note.text} /></div>}
            </> : live ? <div className="empty"><p>Check the transcript, then write the {(SHORT[format] ?? 'note').toLowerCase()}.</p>
              <button className="btn" disabled={!transcript || !!draft} onClick={write}>Write the note</button>
              {draft && <p>Another note is being written. This one can start when it finishes.</p>}</div>
              : <div className="empty"><p>{session.examples
                ? <>There is no written example of this format. Open the session note or home practice, or come back when live AI is {status.notes ? 'unlocked' : 'connected'}.</>
                : 'Live AI is locked. Start a new session and enter the passcode.'}</p></div>}
          </>}
        </div>
        {note && !writing && <div className="actions">
          <label className="check"><input type="checkbox" checked={note.checked} onChange={(e) => update({ checked: e.target.checked })} /><span>I have checked this against the session</span></label>
          <div className="row">
            <button className="btn" onClick={copy}>Copy note</button>
            <button className="btn quiet" onClick={() => setEditing(!editing)}>{editing ? 'Done editing' : 'Edit'}</button>
            {live && <button className="btn quiet" disabled={!!draft} onClick={write}>Write again</button>}
          </div>
          <p role="status" className="copied">{copied}</p>
        </div>}
      </section>
    </div>
  );
}
