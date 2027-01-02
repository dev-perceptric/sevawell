import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { WebAccount } from '@/lib/web';
import { t } from '@/i18n';

/** Turns the second sign-in step on and off. */
export function SecondStep({ account }: { account: WebAccount }) {
  const [state, setState] = React.useState<{ on: boolean; spare: number } | null>(null);
  const [making, setMaking] = React.useState<{ secret: string; picture: string } | null>(null);
  const [codes, setCodes] = React.useState<string[] | null>(null);
  const [stopping, setStopping] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState('');
  const run = async (work: () => Promise<unknown>) => {
    setWorking(true);
    setError('');
    try {
      await work();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setWorking(false);
    }
  };
  React.useEffect(() => {
    account.second.state().then(setState, (reason) => setError(reason instanceof Error ? reason.message : String(reason)));
  }, [account]);
  const problem = error && <p role="alert" className="text-[13px]" style={{ color: 'var(--danger)' }}>{error}</p>;

  if (codes) {
    return (
      <div className="grid gap-3" data-testid="web-spare-codes">
        <p className="text-[14px] font-medium">{t('web.second.codesTitle')}</p>
        <p className="text-[13.5px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{t('web.second.codesBody')}</p>
        <ul className="grid max-w-[340px] grid-cols-2 gap-x-6 gap-y-1.5 font-mono text-[14px]">{codes.map((code) => <li key={code}>{code}</li>)}</ul>
        <div><Button size="sm" onClick={() => setCodes(null)}>{t('web.second.saved')}</Button></div>
      </div>
    );
  }
  if (!state) return problem || null;
  if (making || stopping) {
    return (
      <form
        className="grid max-w-[340px] gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const code = String(new FormData(event.currentTarget).get('code'));
          void run(async () => {
            if (making) setCodes(await account.second.turnOn(code));
            else await account.second.turnOff(code);
            setMaking(null);
            setStopping(false);
            setState(await account.second.state());
          });
        }}
      >
        {making && (
          <>
            <p className="text-[13.5px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{t('web.second.scan')}</p>
            <p className="break-all font-mono text-[14px]" data-testid="web-second-secret">{making.secret}</p>
            <img src={making.picture} alt={t('web.second.picture')} width={180} height={180} className="rounded-md bg-white p-2" />
          </>
        )}
        <Field label={t('web.second.code')} hint={stopping ? t('web.second.spareHint') : undefined}><Input name="code" autoComplete="one-time-code" maxLength={20} autoFocus required /></Field>
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={working}>{making ? t('web.second.confirm') : t('web.second.stop')}</Button>
          <Button type="button" variant="outline" size="sm" disabled={working} onClick={() => { setMaking(null); setStopping(false); setError(''); }}>{t('web.cancel')}</Button>
        </div>
        {problem}
      </form>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {state.on && <p className="text-[14px]">{t('web.second.on', { count: state.spare })}</p>}
        <Button variant="outline" size="sm" disabled={working} onClick={() => (state.on ? setStopping(true) : void run(async () => setMaking(await account.second.start())))}>{state.on ? t('web.second.stop') : t('web.second.start')}</Button>
      </div>
      {problem}
    </>
  );
}
