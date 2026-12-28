import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './app.css';
import { getStatus, type Status, type Turn } from './api';
import { Start } from './Start';
import { Workspace } from './Workspace';

export type Session = {
  title: string; turns: Turn[]; speakers: Record<string, string>;
  /** Notes written in advance for a sample session, shown when live AI is off. */
  examples?: Record<string, string>;
};

function App() {
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState('');
  const [session, setSession] = useState<Session>();
  const [busy, setBusy] = useState(false);

  const load = () => getStatus().then((s) => { setStatus(s); setError(''); }, (e: Error) => setError(e.message));
  useEffect(() => { void load(); }, []);

  const atRisk = busy || (session !== undefined && !session.examples);
  useEffect(() => {
    if (!atRisk) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [atRisk]);

  const open = (next?: Session) => { setBusy(false); setSession(next); scrollTo(0, 0); };
  return (
    <>
      <header className="bar">
        <a className="brand" href="/"><img src="/icon.svg" alt="" />Sevawell</a>
        <p>Demo. Made-up sessions only.</p>
        {session && <button className="btn quiet" onClick={() => {
          if (!atRisk || confirm('Start a new session? This transcript and its notes will be gone.')) open();
        }}>New session</button>}
      </header>
      <main>
        {error && <div className="state"><p role="alert">{error}</p><button className="btn" onClick={load}>Try again</button></div>}
        {!status && !error && <p className="state" role="status">Opening Sevawell</p>}
        {status && (session
          ? <Workspace session={session} status={status} onLocked={load} />
          : <Start status={status} onUnlocked={load} onOpen={open} onBusy={setBusy} />)}
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
