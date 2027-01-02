import * as React from 'react';
import { Check, CircleAlert } from 'lucide-react';
import { MeetingsShell } from '@/components/MeetingsShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { t } from '@/i18n';
import { useGoogleCalendarAuth, useOutlookCalendarAuth } from '@/hooks/useCalendarEvents';
import { webAccount, type WebAccount } from '@/lib/web';
import { SecondStep } from '@/components/WebSecondStep';
import { WebServerHealth } from '@/components/WebServerHealth';

/** Settings for somebody who uses Sevawell in a browser. The desktop app's are about a computer. */
export function WebAccountPage() {
  const account = webAccount();
  if (!account) return null;
  const { user, notes, speech } = account.me;
  return (
    <MeetingsShell activeSummaryFile={null}>
      <div className="mx-auto w-full max-w-[640px] px-6 pb-32 pt-8">
        <h1 className="text-[28px] font-medium leading-tight" style={{ color: 'var(--fg-1)' }}>{t('web.account.title')}</h1>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 break-words text-[14px]" style={{ color: 'var(--fg-2)' }}>{t('web.account.signedInAs', { email: user.email })}</p>
          <Button variant="outline" size="sm" onClick={() => void account.signOut()}>{t('web.account.signOut')}</Button>
        </div>

        <Section title={t('web.account.connections')}>
          <Connection on={speech} name={t('web.account.speech')} body={speech ? t('web.account.speechOn') : t('web.account.speechOff')} />
          <Connection on={notes} name={t('web.account.notes')} body={notes ? t('web.account.notesOn') : t('web.account.notesOff')} />
        </Section>

        {account.me.calendar.on && <Section title={t('web.calendar.title')} body={t('web.calendar.body')}><Calendars /></Section>}

        {account.me.calendar.owner && <Section title={t('web.calendarKey.title')} body={account.me.calendar.on ? t('web.calendarKey.on') : t('web.calendarKey.body')}><CalendarKey account={account} /></Section>}

        {account.me.owner && <Section title={t('web.owner.title')} body={account.me.codes ? t('web.owner.on') : t('web.owner.body')}><CodesKey account={account} /></Section>}

        {!account.me.codes && <Section title={t('web.account.password')} body={t('web.account.passwordBody')}><ChangePassword account={account} /></Section>}

        <Section title={t('web.second.title')} body={t('web.second.body')}><SecondStep account={account} /></Section>

        {account.me.runs && <Section title={t('web.health.title')} body={t('web.health.body')}><WebServerHealth account={account} /></Section>}

        <Section title={t('web.account.data')} body={t('web.account.dataBody')}>
          <Action label={t('web.account.download')} run={() => account.exportAll()} />
        </Section>

        <Section title={t('web.account.activity')} body={t('web.account.activityBody')}><Activity account={account} /></Section>

        <Section title={t('web.account.delete')} body={t('web.account.deleteBody')}><DeleteAccount account={account} /></Section>
      </div>
    </MeetingsShell>
  );
}

export function Section({ title, body, children }: { title: string; body?: string; children: React.ReactNode }) {
  return (
    <section className="mt-9 border-t pt-6" style={{ borderColor: 'var(--border-subtle)' }}>
      <h2 className="text-[16px] font-medium" style={{ color: 'var(--fg-1)' }}>{title}</h2>
      {body && <p className="mt-1 text-[13.5px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{body}</p>}
      <div className="mt-4 grid gap-3">{children}</div>
    </section>
  );
}

function Connection({ on, name, body }: { on: boolean; name: string; body: string }) {
  const Icon = on ? Check : CircleAlert;
  return (
    <div className="flex gap-3">
      <Icon aria-hidden className="mt-0.5 size-[17px] shrink-0" style={{ color: on ? 'hsl(var(--accent-primary))' : 'var(--fg-2)' }} />
      <div>
        <p className="text-[14px]" style={{ color: 'var(--fg-1)' }}>{name}</p>
        <p className="text-[13px]" style={{ color: 'var(--fg-2)' }}>{body}</p>
      </div>
    </div>
  );
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Runs one request at a time and keeps what went wrong. */
export function useAction() {
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState('');
  const run = async (work: () => Promise<unknown>) => {
    setWorking(true);
    setError('');
    try {
      await work();
      return true;
    } catch (reason) {
      setError(messageOf(reason));
      return false;
    } finally {
      setWorking(false);
    }
  };
  return { working, error, run };
}

export function Problem({ children }: { children: string }) {
  return children ? <p role="alert" className="text-[13px]" style={{ color: 'var(--danger)' }}>{children}</p> : null;
}

function Action({ label, run }: { label: string; run: () => Promise<unknown> }) {
  const action = useAction();
  return (
    <>
      <div><Button variant="outline" size="sm" disabled={action.working} onClick={() => void action.run(run)}>{label}</Button></div>
      <Problem>{action.error}</Problem>
    </>
  );
}

/** The owner connects Claritia here, so the server never has to be opened for it. */
function CodesKey({ account }: { account: WebAccount }) {
  const action = useAction();
  const [step, setStep] = React.useState<'closed' | 'key' | 'code'>('closed');
  if (step === 'closed') {
    return <div><Button variant="outline" size="sm" onClick={() => setStep('key')}>{account.me.codes ? t('web.owner.change') : t('web.owner.start')}</Button></div>;
  }
  if (step === 'key') {
    return (
      <form
        key="key"
        className="grid max-w-[340px] gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          if (await action.run(() => account.tryCodesKey(String(data.get('key')), String(data.get('invite'))))) setStep('code');
        }}
      >
        <Field label={t('web.owner.key')}><Input name="key" type="password" autoComplete="off" autoFocus required /></Field>
        <Field label={t('web.owner.invite')}><Input name="invite" type="password" autoComplete="off" required /></Field>
        <div><Button type="submit" variant="outline" size="sm" disabled={action.working}>{t('web.owner.send')}</Button></div>
        <Problem>{action.error}</Problem>
      </form>
    );
  }
  return (
    <form
      key="code"
      className="grid max-w-[340px] gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const code = String(new FormData(event.currentTarget).get('code'));
        if (await action.run(() => account.useCodesKey(code))) location.reload();
      }}
    >
      <p role="status" className="text-[13px]" style={{ color: 'var(--fg-2)' }}>{t('web.code.sent', { email: account.me.user.email })}</p>
      <Field label={t('web.code.field')}><Input name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus required /></Field>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={action.working}>{t('web.owner.turnOn')}</Button>
        <Button type="button" variant="outline" size="sm" disabled={action.working} onClick={() => setStep('key')}>{t('web.owner.again')}</Button>
      </div>
      <Problem>{action.error}</Problem>
    </form>
  );
}

export function Calendars() {
  return (
    <>
      <CalendarRow name={t('web.calendar.google')} auth={useGoogleCalendarAuth()} />
      <CalendarRow name={t('web.calendar.outlook')} auth={useOutlookCalendarAuth()} />
    </>
  );
}

function CalendarRow({ name, auth }: { name: string; auth: ReturnType<typeof useGoogleCalendarAuth> }) {
  const on = auth.status.data?.connected === true;
  const problem = [auth.connect.error, auth.disconnect.error, auth.status.error].map((e) => e?.message).find((m) => m && m !== 'Cancelled');
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px]" style={{ color: 'var(--fg-1)' }}>{on ? t('web.calendar.connected', { name }) : name}</p>
        {auth.connect.isPending ? (
          <Button variant="outline" size="sm" onClick={() => auth.cancel.mutate()}>{t('web.calendar.cancel', { name })}</Button>
        ) : on ? (
          <Button variant="outline" size="sm" disabled={auth.disconnect.isPending} onClick={() => auth.disconnect.mutate()}>{t('web.calendar.disconnect', { name })}</Button>
        ) : (
          <Button variant="outline" size="sm" disabled={auth.status.isPending} onClick={() => auth.connect.mutate()}>{t('web.calendar.connect', { name })}</Button>
        )}
      </div>
      <Problem>{problem ?? ''}</Problem>
    </div>
  );
}

/** The owner connects Zernio here, so the server never has to be opened for it. */
function CalendarKey({ account }: { account: WebAccount }) {
  const action = useAction();
  const [open, setOpen] = React.useState(false);
  if (!open) return <div><Button variant="outline" size="sm" onClick={() => setOpen(true)}>{account.me.calendar.on ? t('web.calendarKey.change') : t('web.calendarKey.start')}</Button></div>;
  return (
    <form
      className="grid max-w-[340px] gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (await action.run(() => account.useCalendarKey(String(data.get('key')), String(data.get('invite'))))) location.reload();
      }}
    >
      <Field label={t('web.calendarKey.key')}><Input name="key" type="password" autoComplete="off" autoFocus required /></Field>
      <Field label={t('web.owner.invite')}><Input name="invite" type="password" autoComplete="off" required /></Field>
      <div><Button type="submit" size="sm" disabled={action.working}>{t('web.owner.turnOn')}</Button></div>
      <Problem>{action.error}</Problem>
    </form>
  );
}

function ChangePassword({ account }: { account: WebAccount }) {
  const action = useAction();
  const [done, setDone] = React.useState(false);
  return (
    <form
      className="grid max-w-[340px] gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        setDone(false);
        if (await action.run(() => account.changePassword(String(data.get('current')), String(data.get('new'))))) {
          form.reset();
          setDone(true);
        }
      }}
    >
      <input type="text" name="email" autoComplete="username" value={account.me.user.email} readOnly hidden />
      <Field label={t('web.account.current')}><Input name="current" type="password" autoComplete="current-password" required /></Field>
      <Field label={t('web.account.new')} hint={t('web.field.passwordHint')}><Input name="new" type="password" autoComplete="new-password" minLength={12} maxLength={200} required /></Field>
      <div><Button type="submit" variant="outline" size="sm" disabled={action.working}>{t('web.account.changePassword')}</Button></div>
      <Problem>{action.error}</Problem>
      {done && <p role="status" className="text-[13px]" style={{ color: 'var(--fg-2)' }}>{t('web.account.passwordChanged')}</p>}
    </form>
  );
}

function Activity({ account }: { account: WebAccount }) {
  const action = useAction();
  const [rows, setRows] = React.useState<Awaited<ReturnType<WebAccount['access']>> | null>(null);
  if (!rows) {
    return (
      <>
        <div><Button variant="outline" size="sm" disabled={action.working} onClick={() => void action.run(async () => setRows(await account.access()))}>{t('web.account.showActivity')}</Button></div>
        <Problem>{action.error}</Problem>
      </>
    );
  }
  return (
    <ul className="grid max-h-[320px] gap-1.5 overflow-auto text-[13px]" style={{ color: 'var(--fg-1)' }}>
      {rows.map((row, i) => (
        <li key={i} className="flex flex-wrap justify-between gap-x-4">
          <span className="first-letter:uppercase">{row.action}</span>
          <span className="tabular-nums" style={{ color: 'var(--fg-2)' }}>{[new Date(row.at * 1000).toLocaleString(), row.address].filter(Boolean).join(', ')}</span>
        </li>
      ))}
    </ul>
  );
}

function DeleteAccount({ account }: { account: WebAccount }) {
  const action = useAction();
  const [asked, setAsked] = React.useState(false);
  if (!asked) return <div><Button variant="outline" size="sm" onClick={() => setAsked(true)}>{t('web.account.delete')}</Button></div>;
  return (
    <form
      className="grid max-w-[340px] gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const proof = String(new FormData(event.currentTarget).get('proof'));
        void action.run(() => account.deleteAccount(proof));
      }}
    >
      {account.me.codes ? (
        <Field label={t('web.account.typeEmail')}><Input name="proof" type="email" autoComplete="off" autoFocus required /></Field>
      ) : (
        <Field label={t('web.field.password')}><Input name="proof" type="password" autoComplete="current-password" autoFocus required /></Field>
      )}
      <div><Button type="submit" variant="destructive" size="sm" disabled={action.working}>{t('web.account.deleteConfirm')}</Button></div>
      <Problem>{action.error}</Problem>
    </form>
  );
}
