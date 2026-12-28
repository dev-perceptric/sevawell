import { useEffect, useRef, useState } from 'react';
import { Confirm } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { ApiError, writeNote, type Status } from './api';
import type { Session } from './main';
import { plain } from './note';
import { formatName, halves, Heard, Paper, type Note } from './views';

type Props = { session: Session; status: Status; onLocked: () => void; onDelete?: () => void };

export function Workspace({ session, status, onLocked, onDelete }: Props) {
  const [turns, setTurns] = useState(session.turns);
  const [names, setNames] = useState(session.speakers);
  const [ownNotes, setOwnNotes] = useState('');
  const [format, setFormat] = useState(status.templates[0].id);
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [draft, setDraft] = useState<{ format: string; text: string }>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState('');
  const [asking, setAsking] = useState(false);
  const request = useRef<AbortController | null>(null);

  const live = status.notes && status.unlocked;
  const nameOf = (s: string) => names[s] || `Speaker ${s}`;
  const transcript = turns.filter((t) => t.text.trim())
    .map((t) => (t.speaker ? `${nameOf(t.speaker)}: ${t.text.trim()}` : t.text.trim())).join('\n');
  const source = `${transcript}\n\n${ownNotes.trim()}`;

  useEffect(() => () => request.current?.abort(), []);

  const example = !live ? session.examples?.[format] : undefined;
  const note = notes[format] ?? (example ? { text: example, from: source, checked: false, example: true } : undefined);
  const update = (change: Partial<Note>) => { if (note) setNotes((n) => ({ ...n, [format]: { ...note, ...change } })); setCopied(''); };

  async function write() {
    const controller = new AbortController();
    request.current = controller;
    setErrors((e) => ({ ...e, [format]: '' }));
    setEditing(false);
    setCopied('');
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

  const empty = live ? <><p>Check the transcript, then write the {formatName(format).toLowerCase()}.</p>
    <Button size="lg" data-act="write" disabled={!transcript || !!draft} onClick={write}>Write the note</Button>
    {draft && <p>Another note is being written. This one can start when it finishes.</p>}</>
    : <p>{session.examples
      ? <>There is no written example of this format. Open the session note or home practice, or come back when live AI is {status.notes ? 'unlocked' : 'connected'}.</>
      : 'Live AI is locked. Start a new session and enter the passcode.'}</p>;

  return (
    <div className={halves}>
      <Heard title={session.title} about={session.about} sample={!!session.examples} editable={live} turns={turns} names={names}
        ownNotes={ownNotes} onOwnNotes={setOwnNotes} onDelete={onDelete}
        onTurn={(i, text) => setTurns((all) => all.map((t, n) => (n === i ? { ...t, text } : t)))}
        onName={(s, name) => setNames((n) => ({ ...n, [s]: name }))} />
      <Paper formats={status.templates.map((t) => t.id)} format={format} notice={status.notice} note={note}
        stale={!!note && !note.example && note.from !== source} draft={draft?.format === format ? draft.text : undefined}
        example={<>We wrote this example in advance. Live AI is {status.notes ? 'locked. Start a new session and enter the passcode to use it.' : 'not connected yet.'}</>}
        error={errors[format]} empty={empty} editing={editing} copied={copied} canWrite={live} busy={!!draft}
        onFormat={(id) => { setFormat(id); setEditing(false); setCopied(''); }}
        onStop={() => { request.current?.abort(); setDraft(undefined); }}
        onText={(text) => update({ text, checked: false })} onChecked={(checked) => update({ checked })}
        onCopy={copy} onEditing={() => setEditing(!editing)} onWrite={() => (note && !note.example ? setAsking(true) : void write())} />
      <Confirm open={asking} onOpen={setAsking} title="Write this note again?" text="The new draft replaces this one, including any changes you made to it." action="Write again" onConfirm={write} />
    </div>
  );
}
