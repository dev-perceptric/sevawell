import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SevawellMark } from '@/components/SevawellMark';
import { t } from '@/i18n';
import { Field } from '@/components/ui/field';
import { webAccount } from '@/lib/web';

type SignInProps = { again?: string; onDone: () => void };
type FirstProps = SignInProps & { onSecond: () => void };

const link = 'cursor-pointer border-0 bg-transparent p-0 text-[13.5px] underline underline-offset-4';

/** Sign in, or make an account. `again` covers the app when a sign-in has run out. */
export function SignIn(props: SignInProps) {
  const account = webAccount();
  const [codes, setCodes] = React.useState(account?.me.codes ?? false);
  // Sign-in codes may have been turned on since this page opened, and reloading it could lose a recording.
  React.useEffect(() => {
    if (!account || !props.again) return;
    void fetch('/api/me').then((response) => response.json()).then((me: { codes?: boolean }) => {
      account.me.codes = Boolean(me.codes);
      setCodes(account.me.codes);
    }).catch(() => {});
  }, [account, props.again]);
  const [second, setSecond] = React.useState(false);
  if (second) return <SecondSignIn {...props} onBack={() => setSecond(false)} />;
  const first = { ...props, onSecond: () => setSecond(true) };
  return codes ? <CodeSignIn {...first} /> : <PasswordSignIn {...first} />;
}

/** Sends a request and returns what went wrong, or ''. `second` runs when the account wants a code from an app as well. */
async function post(path: string, body: object, second: () => void = () => {}): Promise<string> {
  try {
    const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (response.ok) {
      if (((await response.json().catch(() => ({}))) as { second?: boolean }).second) second();
      return '';
    }
    if (response.status === 422) return t('web.code.fullEmail');
    const { detail } = (await response.json().catch(() => ({}))) as { detail?: unknown };
    return typeof detail === 'string' ? detail : t('web.unreachable.title');
  } catch {
    return t('web.unreachable.title');
  }
}

/** In a new tab, so nothing that was typed here is lost. */
function Rules() {
  return (
    <>
      <RuleLink href="/terms/">{t('web.rules.terms')}</RuleLink> <RuleLink href="/privacy/">{t('web.rules.privacy')}</RuleLink>
    </>
  );
}

function RuleLink({ href, children }: { href: string; children: string }) {
  return <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-4">{children}</a>;
}

/** One way in for everybody: a code by email, which also makes the account the first time. */
function CodeSignIn({ again, onDone, onSecond }: FirstProps) {
  const [email, setEmail] = React.useState(again ?? '');
  const [sent, setSent] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState('');
  const [news, setNews] = React.useState('');

  async function attempt(path: string, body: object, then: () => void) {
    setWorking(true);
    setError('');
    setNews('');
    const problem = await post(path, body);
    setWorking(false);
    if (problem) setError(problem);
    else then();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sent) return void attempt('/api/code', { email }, () => setSent(true));
    const code = String(new FormData(event.currentTarget).get('code'));
    const user = again && window.sevawell?.mode === 'account' ? window.sevawell.me.user.id : '';
    setWorking(true);
    setError('');
    let more = false;
    void post('/api/code/check', { code, user }, () => { more = true; }).then((problem) => {
      setWorking(false);
      if (problem) setError(problem);
      else if (more) onSecond();
      else onDone();
    });
  }

  return (
    <main className="grid min-h-dvh place-items-center overflow-auto px-5 py-10" style={{ background: 'var(--page)', color: 'var(--fg-1)' }}>
      <form className="grid w-full max-w-[360px] gap-4" onSubmit={submit} key={String(sent)}>
        <SevawellMark size={40} />
        <div>
          <h1 className="text-[28px] font-medium leading-tight">{sent ? t('web.code.title') : again ? t('web.signIn.again') : t('web.signIn.welcome')}</h1>
          <p className="mt-2 break-words text-[14px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>
            {sent ? t('web.code.sent', { email }) : again ? t('web.signIn.againBody') : t('web.code.intro')}
          </p>
        </div>
        {sent ? (
          <Field label={t('web.code.field')}>
            <Input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\s*(\d\s*){8}" maxLength={12} className="text-[20px] tracking-[0.2em]" autoFocus required />
          </Field>
        ) : (
          <Field label={t('web.field.email')}>
            <Input name="email" type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} readOnly={Boolean(again)} autoFocus={!again} required />
          </Field>
        )}
        {error && <p role="alert" className="text-[13.5px]" style={{ color: 'var(--danger)' }}>{error}</p>}
        {news && <p role="status" className="text-[13.5px]" style={{ color: 'var(--fg-2)' }}>{news}</p>}
        <Button type="submit" disabled={working}>{working ? t('web.working') : sent ? t('web.signIn.submit') : t('web.code.send')}</Button>
        {!sent && !again && <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{t('web.code.agree')} <Rules /></p>}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13.5px]">
          {sent && <button type="button" className={link} disabled={working} onClick={() => void attempt('/api/code', { email }, () => setNews(t('web.code.resent')))}>{t('web.code.resend')}</button>}
          {sent && !again && <button type="button" className={link} onClick={() => { setSent(false); setError(''); setNews(''); }}>{t('web.code.otherEmail')}</button>}
          {!sent && !again && <a href="/demo/" className="underline underline-offset-4">{t('web.demo')}</a>}
          {/* Reloading asks first if a recording would be lost. */}
          {again && <button type="button" className={link} onClick={() => location.reload()}>{t('web.signIn.someoneElse')}</button>}
        </div>
      </form>
    </main>
  );
}

/** A code from the app on the person's phone, for accounts that ask for one. */
function SecondSignIn({ again, onDone, onBack }: SignInProps & { onBack: () => void }) {
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState('');
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code'));
    setWorking(true);
    setError('');
    const problem = await post('/api/second', { code });
    setWorking(false);
    if (problem) setError(problem);
    else onDone();
  }
  return (
    <main className="grid min-h-dvh place-items-center overflow-auto px-5 py-10" style={{ background: 'var(--page)', color: 'var(--fg-1)' }}>
      <form className="grid w-full max-w-[360px] gap-4" onSubmit={(event) => void submit(event)}>
        <SevawellMark size={40} />
        <div>
          <h1 className="text-[28px] font-medium leading-tight">{t('web.second.signIn')}</h1>
          <p className="mt-2 text-[14px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{again ? t('web.signIn.againBody') : t('web.second.signInBody')}</p>
        </div>
        <Field label={t('web.second.code')} hint={t('web.second.spareHint')}>
          <Input name="code" autoComplete="one-time-code" maxLength={20} className="text-[20px] tracking-[0.2em]" autoFocus required />
        </Field>
        {error && <p role="alert" className="text-[13.5px]" style={{ color: 'var(--danger)' }}>{error}</p>}
        <Button type="submit" disabled={working}>{working ? t('web.working') : t('web.signIn.submit')}</Button>
        <button type="button" className={`${link} justify-self-start`} onClick={onBack}>{t('web.second.back')}</button>
      </form>
    </main>
  );
}

/** For a server that can't send email: an invite code, then a password. */
function PasswordSignIn({ again, onDone, onSecond }: FirstProps) {
  const [joining, setJoining] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setWorking(true);
    setError('');
    try {
      const response = await fetch(joining ? '/api/account' : '/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(joining ? { ...data, accepted: data.accepted === 'on' } : data),
      });
      const { detail, second } = (await response.json().catch(() => ({}))) as { detail?: unknown; second?: boolean };
      if (response.ok) return second ? onSecond() : onDone();
      setError(typeof detail === 'string' ? detail : t('web.unreachable.title'));
    } catch {
      setError(t('web.unreachable.title'));
    }
    setWorking(false);
  }

  return (
    <main className="grid min-h-dvh place-items-center overflow-auto px-5 py-10" style={{ background: 'var(--page)', color: 'var(--fg-1)' }}>
      <form className="grid w-full max-w-[360px] gap-4" onSubmit={submit} key={String(joining)}>
        <SevawellMark size={40} />
        <div>
          <h1 className="text-[28px] font-medium leading-tight">{again ? t('web.signIn.again') : joining ? t('web.join.title') : t('web.signIn.title')}</h1>
          {again && <p className="mt-2 text-[14px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{t('web.signIn.againBody')}</p>}
        </div>
        {joining && <Field label={t('web.field.name')}><Input name="name" autoComplete="name" maxLength={100} autoFocus required /></Field>}
        <Field label={t('web.field.email')}><Input name="email" type="email" autoComplete="username" defaultValue={again} readOnly={Boolean(again)} autoFocus={!joining && !again} required /></Field>
        <Field label={t('web.field.password')} hint={joining ? t('web.field.passwordHint') : undefined}>
          <Input name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} minLength={joining ? 12 : undefined} maxLength={200} autoFocus={Boolean(again)} required />
        </Field>
        {joining && (
          <>
            <Field label={t('web.join.code')} hint={t('web.join.codeHint')}><Input name="code" autoComplete="off" required /></Field>
            <label className="flex items-start gap-2.5 text-[13.5px] leading-snug">
              <input type="checkbox" name="accepted" required className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--accent-primary))]" />
              <span>{t('web.join.accept')} <Rules /></span>
            </label>
          </>
        )}
        {error && <p role="alert" className="text-[13.5px]" style={{ color: 'var(--danger)' }}>{error}</p>}
        <Button type="submit" disabled={working}>{working ? t('web.working') : joining ? t('web.join.submit') : t('web.signIn.submit')}</Button>
        {!again && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13.5px]">
            <button type="button" className="cursor-pointer border-0 bg-transparent p-0 underline underline-offset-4" onClick={() => { setJoining(!joining); setError(''); }}>
              {joining ? t('web.join.toSignIn') : t('web.signIn.toJoin')}
            </button>
            <a href="/demo/" className="underline underline-offset-4">{t('web.demo')}</a>
          </div>
        )}
        {/* Reloading asks first if a recording would be lost. */}
        {again && <button type="button" className="justify-self-start cursor-pointer border-0 bg-transparent p-0 text-[13.5px] underline underline-offset-4" onClick={() => location.reload()}>{t('web.signIn.someoneElse')}</button>}
        {!joining && <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{t('web.signIn.forgot')}</p>}
      </form>
    </main>
  );
}

export function Unreachable() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-4 px-5 text-center" style={{ background: 'var(--page)', color: 'var(--fg-1)' }}>
      <SevawellMark size={40} />
      <h1 className="text-[22px] font-medium">{t('web.unreachable.title')}</h1>
      <Button onClick={() => location.reload()}>{t('web.unreachable.retry')}</Button>
    </main>
  );
}
