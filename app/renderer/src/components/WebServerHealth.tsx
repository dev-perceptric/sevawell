import * as React from 'react';
import { Check, CircleAlert } from 'lucide-react';
import type { ServerHealth, WebAccount } from '@/lib/web';
import { t } from '@/i18n';

/** What web/server/watch.py can find. */
const problemText = (code: string) => (({
  database: t('web.health.database'), disk: t('web.health.disk'), backup: t('web.health.backup'),
  notes: t('web.health.notes'), speech: t('web.health.speech'), leftover: t('web.health.leftover'),
}) as Record<string, string>)[code] ?? code;

/** For the person who runs the server: what is wrong, and when the notes were last backed up. */
export function WebServerHealth({ account }: { account: WebAccount }) {
  const [health, setHealth] = React.useState<ServerHealth | null>(null);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    account.health().then(setHealth, (reason) => setError(reason instanceof Error ? reason.message : String(reason)));
  }, [account]);
  if (error) return <p role="alert" className="text-[13px]" style={{ color: 'var(--danger)' }}>{error}</p>;
  if (!health) return null;
  const { on, made } = health.backups;
  return (
    <>
      {health.problems.length
        ? health.problems.map((code) => <Row key={code} good={false} name={t('web.health.problem')} body={problemText(code)} />)
        : <Row good name={t('web.health.good')} body={t('web.health.goodBody')} />}
      <Row good={on && Boolean(made)} name={t('web.health.backups')} body={!on ? t('web.health.backupsOff') : made ? t('web.health.backupsOn', { date: new Date(made * 1000).toLocaleString() }) : t('web.health.backupsNone')} />
      <Row good={health.alerts} name={t('web.health.alerts')} body={health.alerts ? t('web.health.alertsOn') : t('web.health.alertsOff')} />
    </>
  );
}

function Row({ good, name, body }: { good: boolean; name: string; body: string }) {
  const Icon = good ? Check : CircleAlert;
  return (
    <div className="flex gap-3">
      <Icon aria-hidden className="mt-0.5 size-[17px] shrink-0" style={{ color: good ? 'hsl(var(--accent-primary))' : 'var(--fg-2)' }} />
      <div>
        <p className="text-[14px]" style={{ color: 'var(--fg-1)' }}>{name}</p>
        <p className="text-[13px]" style={{ color: 'var(--fg-2)' }}>{body}</p>
      </div>
    </div>
  );
}
