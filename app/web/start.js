/**
 * Decides what this page is, before any of the interface loads: the real app for somebody with an
 * account, or the demo. `window.sevawell` tells the interface which one it is (lib/web.ts).
 */
import './buffer.js';
import { openAccount } from './account/bridge.js';
import { get } from './account/api.js';
import { openDemo } from './bridge.js';

// A phone has no room for the sidebar beside a note, so it starts closed there.
if (window.innerWidth < 760 && sessionStorage.getItem('steno-sidebar-collapsed') === null) {
  sessionStorage.setItem('steno-sidebar-collapsed', 'true');
}

const isDemo = () => location.pathname === '/demo/';

/** "demo", "sign-in" or "account". A server without accounts, or no server at all, means the demo. */
export async function whatIsThis() {
  if (isDemo()) return 'demo';
  let me;
  try {
    me = await get('/api/me', { ask: false });
  } catch (error) {
    if (error.status === 404) return 'demo';
    throw error;
  }
  if (!me.accounts) return 'demo';
  window.sevawell = { mode: 'account', me };
  return me.user ? 'account' : 'sign-in';
}

export function open(what) {
  if (what === 'demo') {
    window.sevawell = { mode: 'demo' };
    openDemo();
  } else {
    const { me } = window.sevawell;
    window.sevawell = Object.assign(openAccount(me), { mode: 'account', me });
  }
  // Last, because the interface starts as soon as this exists.
  require('../preload.js');
}
