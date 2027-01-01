/**
 * The interface as a web page: the demo, a sign-in, or the real app. app/web/start.js decides.
 * Import nothing from src here directly: it reads which of them this is as soon as it loads.
 */
import * as React from 'react';
import ReactDOM from 'react-dom/client';
import { open, whatIsThis } from 'virtual:web-bridge';
import '@fontsource-variable/commissioner';
import '@fontsource-variable/hanken-grotesk';
import '@/globals.css';

async function start() {
  const state = new URLSearchParams(location.search).get('calendar');
  if (state) {
    // Out of the address, so that going back or reloading does not use the link twice.
    history.replaceState(null, '', location.pathname);
    const [{ CalendarDone }, { applyInitialTheme }] = await Promise.all([import('@/routes/WebCalendarDone'), import('@/hooks/useTheme')]);
    applyInitialTheme();
    ReactDOM.createRoot(document.getElementById('root')!).render(<CalendarDone state={state} />);
    return;
  }
  const what = await whatIsThis().catch(() => 'unreachable' as const);
  if (what === 'demo' || what === 'account') {
    open(what);
    // Not before: the interface looks for its bridge as soon as it loads.
    await import('../src/main');
    if (what === 'demo') return;
    const { SignIn } = await import('@/routes/WebSignIn');
    window.addEventListener('sevawell:signed-out', () => cover(SignIn));
    return;
  }
  const [{ SignIn, Unreachable }, { applyInitialTheme }] = await Promise.all([import('@/routes/WebSignIn'), import('@/hooks/useTheme')]);
  applyInitialTheme();
  ReactDOM.createRoot(document.getElementById('root')!).render(
    what === 'sign-in' ? <SignIn onDone={() => location.reload()} /> : <Unreachable />,
  );
}

/** Hides everything behind a sign-in. The app stays as it was underneath, so no work is lost. */
function cover(SignIn: React.ComponentType<{ again?: string; onDone: () => void }>) {
  const app = document.getElementById('root')!;
  const layer = document.body.appendChild(document.createElement('div'));
  layer.style.cssText = 'position:fixed;inset:0;z-index:1000;overflow:auto;background:var(--page)';
  const hidden = [...document.body.children].filter((x): x is HTMLElement => x instanceof HTMLElement && x !== layer);
  hidden.forEach((x) => { x.inert = true; x.style.visibility = 'hidden'; });
  const root = ReactDOM.createRoot(layer);
  const account = window.sevawell?.mode === 'account' ? window.sevawell.me.user.email : '';
  root.render(<SignIn again={account} onDone={() => {
    root.unmount();
    layer.remove();
    hidden.forEach((x) => { x.inert = false; x.style.visibility = ''; });
    app.focus();
    window.dispatchEvent(new CustomEvent('sevawell:signed-in'));
  }} />);
}

void start();
