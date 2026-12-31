import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useClinicalAction } from '@/hooks/useClinical';
import { ipc } from '@/lib/ipc';
import { t } from '@/i18n';

export type PasscodeMode = 'set' | 'change' | 'remove';

interface PasscodeDialogProps {
  mode: PasscodeMode;
  open: boolean;
  cancelLabel?: string;
  onClose: () => void;
}

export function PasscodeDialog({ open, onClose, ...props }: PasscodeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="max-w-md" data-passcode-dialog>
        {/* Mounted per opening, so no passcode stays behind in its fields. */}
        <PasscodeForm {...props} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function PasscodeForm({ mode, cancelLabel, onClose }: Omit<PasscodeDialogProps, 'open'>) {
  const [current, setCurrent] = React.useState('');
  const [next, setNext] = React.useState('');
  const [repeat, setRepeat] = React.useState('');
  const [mismatch, setMismatch] = React.useState(false);
  const save = useClinicalAction((from: string, to: string) =>
    mode === 'remove' ? ipc().clinical.removePasscode(from) : ipc().clinical.setPasscode(from, to));
  const error = mismatch ? t('passcode.mismatch') : save.error?.message;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const different = mode !== 'remove' && next !== repeat;
    setMismatch(different);
    if (!different) save.mutate([current, next], { onSuccess: onClose });
  };

  const field = (label: string, value: string, onChange: (v: string) => void, hint?: string) => (
    <label className="flex flex-col gap-1.5 text-[13px]" style={{ color: 'var(--fg-2)' }}>
      {label}
      <Input type="password" autoComplete="off" required placeholder={hint} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>
          {mode === 'set' ? t('passcode.title') : mode === 'change' ? t('passcode.changeTitle') : t('passcode.removeTitle')}
        </DialogTitle>
        <DialogDescription>{mode === 'remove' ? t('passcode.removeBody') : t('passcode.body')}</DialogDescription>
      </DialogHeader>
      {mode !== 'set' && field(t('passcode.current'), current, setCurrent)}
      {mode !== 'remove' && field(t('passcode.new'), next, setNext, t('passcode.hint'))}
      {mode !== 'remove' && field(t('passcode.repeat'), repeat, setRepeat)}
      {error && <p role="alert" className="m-0 text-[13px]" style={{ color: 'var(--danger)' }}>{error}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>{cancelLabel ?? t('passcode.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>
          {mode === 'remove' ? t('passcode.remove') : t('passcode.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}
