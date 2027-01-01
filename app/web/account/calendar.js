/** Connecting a calendar. Google or Microsoft asks in a tab of its own, so a recording here never stops for it. */
import { call, get, send } from './api.js';

const WAIT = 10 * 60 * 1000;

export function calendar({ broadcast, notify }) {
  let told = ''; // the calendars we last said could not be read
  const waiting = new Map(); // provider → how to end the wait
  // The other tab tells us how it went (routes/WebCalendarDone.tsx).
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('sevawell-calendar');
  const settle = (provider, error) => waiting.get(provider)?.(error);
  if (channel) {
    channel.onmessage = ({ data }) => {
      if (data.provider) {
        settle(data.provider);
        broadcast(`${data.provider}-auth-changed`, {});
      } else for (const provider of [...waiting.keys()]) settle(provider, new Error(data.error));
    };
  }

  return {
    async connect(provider) {
      // Before anything is waited for: a browser only opens a tab straight after a click.
      const tab = window.open('', '_blank');
      if (!tab) throw new Error('Your browser blocked the calendar window. Allow pop-ups for this site, then try again.');
      settle(provider, new Error('Cancelled'));
      const done = new Promise((resolve, reject) => {
        const timer = setTimeout(() => settle(provider, new Error('That took too long. Please try again.')), WAIT);
        waiting.set(provider, (error) => {
          clearTimeout(timer);
          waiting.delete(provider);
          if (error) reject(error);
          else resolve({});
        });
      });
      done.catch(() => {});
      try {
        const { url } = await send('POST', `/api/calendar/${provider}`);
        if (new URL(url).protocol !== location.protocol) throw new Error('The calendar sign-in couldn’t be opened.');
        tab.opener = null;
        tab.location.replace(url);
      } catch (error) {
        tab.close();
        settle(provider, error);
      }
      return done;
    },
    cancel: async (provider) => { settle(provider, new Error('Cancelled')); },
    status: async (provider) => ({ connected: (await get('/api/calendar'))[provider] }),
    async disconnect(provider) {
      await call(`/api/calendar/${provider}`, { method: 'DELETE' });
      broadcast(`${provider}-auth-changed`, {});
    },
    async events() {
      const { connected, visits, unread } = await get('/api/calendar/visits');
      const names = unread.map((provider) => (provider === 'google' ? 'Google' : 'Outlook')).join(' and ');
      if (names && names !== told) notify(`Your ${names} calendar couldn’t be read, so some visits may be missing. Sevawell will keep trying.`);
      told = names;
      return connected ? { events: visits } : { success: false, needsAuth: true };
    },
  };
}
