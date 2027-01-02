import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { meetingsKeys } from '@/hooks/meetingKeys';
import type { Report } from '@/lib/ipc';
import { webAccount } from '@/lib/web';
import { t } from '@/i18n';

const when = (at: string) => new Date(at).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
/** What people type is text, not formatting. */
const plain = (text: string) => text.replace(/[\\`*_{}[\]()#+\-.!|<>~]/g, '\\$&');

/** The signature and the addenda as they go along in a copy, a file or a PDF. Empty for a note that isn't signed. */
export function signatureMarkdown(report: Pick<Report, 'signed' | 'addenda'>): string {
  if (!report.signed) return '';
  return ['', '---', `**${plain(t('web.sign.signed', { name: report.signed.name, date: when(report.signed.at) }))}**`,
    ...(report.addenda ?? []).map((a) => `**${plain(t('web.sign.addendum', { name: a.name, date: when(a.at) }))}**\n\n${plain(a.text).replace(/\n/g, '  \n')}`)].join('\n\n');
}

/** Signing a report, and what was added to it after that. */
export function WebSignature({ summaryFile, report, waiting }: { summaryFile: string; report: Report; waiting: boolean }) {
  const account = webAccount();
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState('');
  if (!account) return null;
  const { signed, addenda = [] } = report;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name')).trim();
    setWorking(true);
    setError('');
    try {
      if (signed) await account!.addAddendum(summaryFile, report.id, String(data.get('text')).trim(), name);
      else await account!.sign(summaryFile, report.id, report.content, name);
      await qc.invalidateQueries({ queryKey: meetingsKeys.all });
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="grid gap-4 border-t pt-5" style={{ borderColor: 'var(--border-subtle)', maxWidth: '72ch' }} data-testid="web-signature">
      {signed && <p className="text-[14px] font-medium" style={{ color: 'var(--fg-1)' }}>{t('web.sign.signed', { name: signed.name, date: when(signed.at) })}</p>}
      {addenda.map((one) => (
        <div key={one.id}>
          <p className="text-[13px]" style={{ color: 'var(--fg-2)' }}>{t('web.sign.addendum', { name: one.name, date: when(one.at) })}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[14.5px] leading-relaxed" style={{ color: 'var(--fg-1)' }}>{one.text}</p>
        </div>
      ))}
      <div><Button size="sm" variant="outline" disabled={waiting} onClick={() => { setError(''); setOpen(true); }}>{signed ? t('web.sign.add') : t('web.sign.start')}</Button></div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
            <DialogHeader>
              <DialogTitle>{signed ? t('web.sign.addTitle') : t('web.sign.title')}</DialogTitle>
              <DialogDescription>{signed ? t('web.sign.addBody') : t('web.sign.body')}</DialogDescription>
            </DialogHeader>
            {signed && (
              <Field label={t('web.sign.addText')}>
                <textarea name="text" required maxLength={20000} autoFocus className="min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-[14px] font-normal leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              </Field>
            )}
            <Field label={t('web.sign.name')} hint={t('web.sign.nameHint')}><Input name="name" defaultValue={signed?.name ?? account.me.user.name} minLength={2} maxLength={120} autoComplete="off" required /></Field>
            {error && <p role="alert" className="text-[13.5px]" style={{ color: 'var(--danger)' }}>{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={working} onClick={() => setOpen(false)}>{t('web.cancel')}</Button>
              <Button type="submit" disabled={working}>{signed ? t('web.sign.add') : t('web.sign.confirm')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
