import * as React from 'react';
import { SevawellMark } from '@/components/SevawellMark';
import { t } from '@/i18n';

/** Where Google or Microsoft sends somebody back to, in the tab that the calendar sign-in opened. */
export function CalendarDone({ state }: { state: string }) {
  const [message, setMessage] = React.useState('');
  const asked = React.useRef(false);
  React.useEffect(() => {
    if (asked.current) return; // The link works once.
    asked.current = true;
    const tell = (data: { provider?: string; error?: string }) => {
      const channel = new BroadcastChannel('sevawell-calendar');
      channel.postMessage(data);
      channel.close();
    };
    void (async () => {
      let provider: string | undefined;
      let error = t('web.unreachable.title');
      try {
        const response = await fetch('/api/calendar/finish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state }) });
        const body = (await response.json()) as { provider?: string; detail?: unknown };
        if (response.ok) provider = body.provider;
        else if (typeof body.detail === 'string') error = body.detail;
      } catch {
        // The message above says it.
      }
      tell(provider ? { provider } : { error });
      setMessage(provider ? t('web.calendar.done') : error);
      if (provider) window.close(); // Browsers allow this only in some cases, so the page also says it.
    })();
  }, [state]);
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10" style={{ background: 'var(--page)', color: 'var(--fg-1)' }}>
      <div className="grid w-full max-w-[360px] gap-4">
        <SevawellMark size={40} />
        <p role="status" className="text-[16px] leading-relaxed">{message || t('web.working')}</p>
      </div>
    </main>
  );
}
