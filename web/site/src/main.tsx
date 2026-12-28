import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import { Confirm } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { getStatus, type Status, type Turn } from './api';
import { Start } from './Start';
import { AiStatus, Shell, Sidebar } from './views';
import { Workspace } from './Workspace';

export type Session = {
  id: string; title: string; about: string; turns: Turn[]; speakers: Record<string, string>;
  /** Notes written in advance for a sample session, shown when live AI is off. */
  examples?: Record<string, string>;
};

function App() {
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState('');
  // Sessions live only here, in the open page. Each stays mounted, so switching keeps its notes.
  const [sessions, setSessions] = useState<Session[]>([]);
  const [active, setActive] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [round, setRound] = useState(0);
  const [deleting, setDeleting] = useState<string>();

  const load = () => getStatus().then((s) => { setStatus(s); setError(''); }, (e: Error) => setError(e.message));
  useEffect(() => { void load(); }, []);

  const own = sessions.filter((s) => !s.examples);
  const atRisk = busy || own.length > 0;
  useEffect(() => {
    if (!atRisk) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [atRisk]);

  const show = (id?: string) => { setActive(id); scrollTo(0, 0); };
  const openSample = (id: string) => {
    const s = status?.samples.find((x) => x.id === id);
    if (s && !sessions.some((x) => x.id === id)) {
      setSessions((all) => [...all, { id, title: s.title, about: s.about, turns: s.turns, speakers: s.speakers, examples: s.notes }]);
    }
    show(id);
  };
  const openOwn = (heard: Pick<Session, 'turns' | 'speakers'>) => {
    const id = crypto.randomUUID();
    const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    setSessions((all) => [...all, { ...heard, id, title: `Session at ${time}`, about: 'Kept until you close this page' }]);
    setRound((r) => r + 1);
    show(id);
  };
  const remove = (id: string) => {
    setSessions((all) => all.filter((s) => s.id !== id));
    show();
  };

  return (
    <Shell className="min-h-dvh min-[761px]:h-dvh" side={
      <Sidebar own={own} samples={status?.samples ?? []} active={active} recording={recording} onNew={() => show()}
        onOpen={(id) => (own.some((s) => s.id === id) ? show(id) : openSample(id))}
        status={status && <AiStatus>{!status.notes ? 'Live AI is not connected yet' : status.unlocked ? 'Live AI is on' : 'Live AI is locked'}</AiStatus>} />
    } main={
      <main className="relative pair:overflow-y-auto">
        {error && <div className="grid justify-items-center gap-5 px-5 py-[18vh] text-center"><p role="alert">{error}</p><Button onClick={load}>Try again</Button></div>}
        {!status && !error && <p className="px-5 py-[18vh] text-center" role="status">Opening Sevawell</p>}
        {status && <div hidden={!!active}>
          <Start key={round} status={status} onUnlocked={load} onSample={openSample} onOpen={openOwn} onBusy={setBusy} onRecording={setRecording} /></div>}
        {status && sessions.map((s) => <div key={s.id} className="pair:h-full" hidden={s.id !== active}>
          <Workspace session={s} status={status} onLocked={load} onDelete={s.examples ? undefined : () => setDeleting(s.id)} /></div>)}
        <Confirm open={!!deleting} onOpen={(open) => { if (!open) setDeleting(undefined); }} danger title="Delete this session?"
          text="Its transcript and notes will be gone. This cannot be undone." action="Delete session" onConfirm={() => remove(deleting!)} />
      </main>
    } />
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
