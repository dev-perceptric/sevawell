import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './app.css';
import { getStatus, type Status, type Turn } from './api';
import { Start } from './Start';
import { Sidebar } from './views';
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
    if (!confirm('Delete this session? Its transcript and notes will be gone.')) return;
    setSessions((all) => all.filter((s) => s.id !== id));
    show();
  };

  return (
    <div className="sw app"><div className="shell">
      <Sidebar own={own} samples={status?.samples ?? []} active={active} recording={recording} onNew={() => show()}
        onOpen={(id) => (own.some((s) => s.id === id) ? show(id) : openSample(id))}
        status={status && <><b>{!status.notes ? 'Live AI is not connected yet' : status.unlocked ? 'Live AI is on' : 'Live AI is locked'}</b>Demonstration. Fictional sessions only.</>} />
      <main>
        {error && <div className="state"><p role="alert">{error}</p><button className="btn" onClick={load}>Try again</button></div>}
        {!status && !error && <p className="state" role="status">Opening Sevawell</p>}
        {status && <div hidden={!!active}>
          <Start key={round} status={status} onUnlocked={load} onSample={openSample} onOpen={openOwn} onBusy={setBusy} onRecording={setRecording} /></div>}
        {status && sessions.map((s) => <div key={s.id} className="slot" hidden={s.id !== active}>
          <Workspace session={s} status={status} onLocked={load} onDelete={s.examples ? undefined : () => remove(s.id)} /></div>)}
      </main>
    </div></div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
