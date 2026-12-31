import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SevawellMark } from '@/components/SevawellMark';
import { t } from '@/i18n';
import { Field } from '@/components/ui/field';

/** Sign in, or make an account. `again` covers the app when a sign-in has run out. */
export function SignIn({ again, onDone }: { again?: string; onDone: () => void }) {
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
              {t('web.join.accept')}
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
