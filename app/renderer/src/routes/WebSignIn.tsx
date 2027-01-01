import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SevawellMark } from '@/components/SevawellMark';
import { t } from '@/i18n';
import { Field } from '@/components/ui/field';

/** Why Google sign-in did not finish. The reasons come from web/server/google.py. */
function explain(problem: string): string {
  switch (problem) {
    case 'cancelled': return t('web.google.cancelled');
    case 'expired': return t('web.google.expired');
    case 'unverified': return t('web.google.unverified');
    case 'taken': return t('web.google.taken');
    case 'full': return t('web.google.full');
    default: return t('web.google.failed');
  }
}

/** In Google's own colours, which it asks for on a sign-in button. */
const GoogleMark = () => (
  <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

/** Sign in, or make an account. `again` covers the app when a sign-in has run out. */
export function SignIn({ again, onDone }: { again?: string; onDone: () => void }) {
  const me = window.sevawell?.mode === 'account' ? window.sevawell.me : null;
  const google = Boolean(me?.google && (!again || me.user?.google));
  const [password, setPassword] = React.useState(!google);
  const [joining, setJoining] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState(() => {
    const problem = again ? null : new URLSearchParams(location.search).get('problem');
    return problem ? explain(problem) : '';
  });

  // Google opens in a small window here, so what is unsaved on this page stays. Its last page
  // reports back. Whether that window was closed can't be seen: Google's pages may cut the tie.
  const finished = React.useEffectEvent(async (problem: string | null) => {
    if (problem) return setError(explain(problem));
    const now = await fetch('/api/me').then((response) => response.json(), () => null);
    if (now?.user?.email === again) return onDone();
    setError(now ? t('web.google.wrongPerson', { email: again }) : t('web.unreachable.title'));
  });
  React.useEffect(() => {
    if (!again || !google) return;
    const channel = new BroadcastChannel('sevawell-google');
    channel.onmessage = ({ data }) => void finished(data.problem);
    return () => channel.close();
  }, [again, google]);

  function withGoogle() {
    setError('');
    if (!again) return location.assign('/api/google/start');
    const small = window.open(`/api/google/start?popup=true&email=${encodeURIComponent(again)}`, 'sevawell-google', 'popup,width=480,height=640');
    if (!small) setError(t('web.google.blocked'));
  }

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
      if (response.ok) return onDone();
      const { detail } = (await response.json().catch(() => ({}))) as { detail?: unknown };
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
          <h1 className="text-[28px] font-medium leading-tight">{again ? t('web.signIn.again') : joining ? t('web.join.title') : google ? t('web.signIn.welcome') : t('web.signIn.title')}</h1>
          {again && <p className="mt-2 text-[14px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{t('web.signIn.againBody')}</p>}
        </div>
        {password && (
          <>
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
                  {t('web.join.accept')}
                </label>
              </>
            )}
          </>
        )}
        {error && <p role="alert" className="text-[13.5px]" style={{ color: 'var(--danger)' }}>{error}</p>}
        {!password && (
          <>
            <Button type="button" size="lg" variant="outline" className="gap-3" onClick={withGoogle}>
              <GoogleMark />
              {t('web.google.continue')}
            </Button>
            {!again && <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{t('web.google.agree')}</p>}
          </>
        )}
        {password && <Button type="submit" disabled={working}>{working ? t('web.working') : joining ? t('web.join.submit') : t('web.signIn.submit')}</Button>}
        {!again && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13.5px]">
            <button type="button" className="cursor-pointer border-0 bg-transparent p-0 underline underline-offset-4" onClick={() => { if (google) setPassword(!password); else setJoining(!joining); setError(''); }}>
              {google ? (password ? t('web.google.useGoogle') : t('web.google.useEmail')) : joining ? t('web.join.toSignIn') : t('web.signIn.toJoin')}
            </button>
            <a href="/demo/" className="underline underline-offset-4">{t('web.demo')}</a>
          </div>
        )}
        {/* Reloading asks first if a recording would be lost. */}
        {again && <button type="button" className="justify-self-start cursor-pointer border-0 bg-transparent p-0 text-[13.5px] underline underline-offset-4" onClick={() => location.reload()}>{t('web.signIn.someoneElse')}</button>}
        {password && !joining && <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>{t('web.signIn.forgot')}</p>}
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
