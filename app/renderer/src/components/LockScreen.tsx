import * as React from 'react';
import { Fingerprint } from 'lucide-react';
import { PasscodeDialog } from '@/components/PasscodeDialog';
import { SevawellMark } from '@/components/SevawellMark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useClinicalAction, useClinicalLockEvents, useClinicalStatus } from '@/hooks/useClinical';
import { ipc } from '@/lib/ipc';
import { t } from '@/i18n';

/**
 * Covers the whole window while the app is locked. The main process refuses
 * every request for a note meanwhile (app/clinical-ipc.js), so this is the
 * visible half. A modal <dialog> sits above every other layer and makes the
 * page under it inert, open menus and dialogs included.
 */
export function LockScreen({ recording }: { recording: boolean }) {
  useClinicalLockEvents();
  const status = useClinicalStatus();
  if (!status.data?.locked) return null;
  return <LockDialog recording={recording} touchId={status.data.touchId} />;
}

function LockDialog({ recording, touchId }: { recording: boolean; touchId: boolean }) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [passcode, setPasscode] = React.useState('');
  const unlock = useClinicalAction((code: string) => ipc().clinical.unlock(code));
  const touch = useClinicalAction(() => ipc().clinical.unlockWithTouchId());
  const busy = unlock.isPending || touch.isPending;
  const error = unlock.error ?? touch.error;

  // Before paint, so a note is not on screen for a frame.
  React.useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !passcode) return;
    touch.reset();
    unlock.mutate([passcode], { onError: () => setPasscode('') });
  };

  return (
    <dialog
      ref={ref}
      data-lock-screen
      aria-labelledby="lock-title"
      // Chromium closes a dialog on a second Escape even when the first was refused.
      onKeyDown={(e) => { if (e.key === 'Escape') e.preventDefault(); }}
      onCancel={(e) => e.preventDefault()}
      onClose={(e) => e.currentTarget.showModal()}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none border-0 p-6"
      style={{ background: 'var(--page)', color: 'var(--fg-1)' }}
    >
      <form onSubmit={submit} className="mx-auto flex h-full w-full max-w-[300px] flex-col justify-center gap-3">
        <SevawellMark size={40} />
        <h1 id="lock-title" className="m-0 mt-2 text-[26px] font-normal" style={{ fontFamily: 'var(--font-serif)', letterSpacing: '-0.02em' }}>
          {t('lock.title')}
        </h1>
        <p className="m-0 mb-2 text-[14px] leading-relaxed" style={{ color: 'var(--fg-2)' }}>
          {t('lock.body')} {recording && t('lock.recording')}
        </p>
        <Input
          type="password"
          autoFocus
          autoComplete="off"
          aria-label={t('lock.passcode')}
          placeholder={t('lock.passcode')}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'lock-error' : undefined}
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
        />
        {error && (
          <p id="lock-error" role="alert" className="m-0 text-[13px]" style={{ color: 'var(--danger)' }}>
            {error.message}
          </p>
        )}
        <Button type="submit" disabled={busy || !passcode}>{t('lock.unlock')}</Button>
        {touchId && (
          <Button type="button" variant="outline" disabled={busy} onClick={() => { unlock.reset(); touch.mutate([]); }}>
            <Fingerprint aria-hidden size={16} /> {t('lock.touchId')}
          </Button>
        )}
      </form>
    </dialog>
  );
}

/** Offers a passcode once per launch until there is one. */
export function PasscodeSuggestion({ blocked }: { blocked: boolean }) {
  const status = useClinicalStatus();
  const [dismissed, setDismissed] = React.useState(false);
  return (
    <PasscodeDialog
      mode="set"
      open={Boolean(status.data?.suggestPasscode) && !dismissed && !blocked}
      cancelLabel={t('passcode.later')}
      onClose={() => setDismissed(true)}
    />
  );
}
